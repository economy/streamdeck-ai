import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { ensureCursorReady } from "@streamdeck-ai/shared";

import type { BridgeConfig, Shortcut } from "./config.js";

const execFileAsync = promisify(execFile);

export interface KeystrokeRunner {
  activateApp(appName: string): Promise<void>;
  keystroke(shortcut: Shortcut): Promise<void>;
  keyDown(shortcut: Shortcut): Promise<void>;
  keyUp(shortcut: Shortcut): Promise<void>;
}

/**
 * AppleScript-backed keystroke runner for macOS Cursor control.
 */
export class MacOsKeystrokeRunner implements KeystrokeRunner {
  async activateApp(appName: string): Promise<void> {
    await ensureCursorReady({ appName });
  }

  async keystroke(shortcut: Shortcut): Promise<void> {
    const using = usingClause(shortcut.modifiers);
    await this.runOsascript(
      `tell application "System Events" to keystroke ${keyLiteral(shortcut.key)}${using}`,
    );
  }

  async keyDown(shortcut: Shortcut): Promise<void> {
    const lines = [
      'tell application "System Events"',
      ...shortcut.modifiers.map((m) => `key down ${m}`),
      `key down ${keyLiteral(shortcut.key)}`,
      "end tell",
    ];
    await this.runOsascript(lines.join("\n"));
  }

  async keyUp(shortcut: Shortcut): Promise<void> {
    const lines = [
      'tell application "System Events"',
      `key up ${keyLiteral(shortcut.key)}`,
      ...[...shortcut.modifiers].reverse().map((m) => `key up ${m}`),
      "end tell",
    ];
    await this.runOsascript(lines.join("\n"));
  }

  private async runOsascript(source: string): Promise<void> {
    await execFileAsync("osascript", ["-e", source]);
  }
}

/**
 * Injects Cursor IDE shortcuts; tolerates Cursor restarts mid-session.
 */
export class IdeController {
  private pttHeld = false;

  constructor(
    private readonly config: BridgeConfig,
    private readonly runner: KeystrokeRunner = new MacOsKeystrokeRunner(),
  ) {}

  async approve(): Promise<void> {
    await this.activateAnd(this.config.shortcuts.approve);
  }

  async skip(): Promise<void> {
    await this.activateAnd(this.config.shortcuts.skip);
  }

  async allowlist(): Promise<void> {
    await this.activateAnd(this.config.shortcuts.allowlist);
  }

  async focusAgents(): Promise<void> {
    await this.activateAnd(this.config.shortcuts.focusAgents);
  }

  async pttStart(): Promise<void> {
    if (this.pttHeld) {
      return;
    }
    try {
      await this.runner.activateApp(this.config.cursorAppName);
      await this.runner.keyDown(this.config.shortcuts.ptt);
      this.pttHeld = true;
    } catch (err) {
      this.pttHeld = false;
      throw err;
    }
  }

  async pttEnd(): Promise<void> {
    if (!this.pttHeld) {
      return;
    }
    try {
      await this.runner.keyUp(this.config.shortcuts.ptt);
    } finally {
      // Always clear — Cursor may have restarted mid-hold.
      this.pttHeld = false;
    }
  }

  /** Reset transient input state after Cursor restarts. */
  resetTransientState(): void {
    this.pttHeld = false;
  }

  private async activateAnd(shortcut: Shortcut): Promise<void> {
    await this.runner.activateApp(this.config.cursorAppName);
    await this.runner.keystroke(shortcut);
  }
}

function usingClause(modifiers: Shortcut["modifiers"]): string {
  if (modifiers.length === 0) {
    return "";
  }
  const mapped = modifiers.map((m) => `${m} down`).join(", ");
  return ` using {${mapped}}`;
}

function keyLiteral(key: string): string {
  const special: Record<string, string> = {
    return: "return",
    enter: "return",
    escape: "escape",
    tab: "tab",
    space: "space",
  };
  const normalized = key.toLowerCase();
  if (special[normalized]) {
    return special[normalized];
  }
  if (normalized.length === 1) {
    return `"${normalized}"`;
  }
  return `"${key}"`;
}
