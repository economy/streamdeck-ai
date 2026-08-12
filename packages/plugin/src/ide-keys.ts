import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { retryAsync } from "@streamdeck-ai/shared";
import streamDeck from "@elgato/streamdeck";

import { altAgentMap } from "./alt-agent-map.js";
import { bridgeClient } from "./bridge-client.js";
import { HID_CLICK_JXA, LIST_CURSOR_BUTTONS_JXA, RAISE_AGENTS_JXA } from "./model-picker-ax.js";
import {
  clickCenter,
  hitMatchesNeedles,
  MULTITASK_NEEDLES,
  parseAxDump,
  pickNamedHit,
} from "./model-picker-target.js";
import {
  FOCUS_NEXT_PART_SHORTCUT,
  SELECT_MODEL_SHORTCUT,
} from "./select-model-binding.js";

const execFileAsync = promisify(execFile);

type Modifier = "command" | "control" | "option" | "shift";

type Shortcut = {
  key: string;
  modifiers?: Modifier[];
};

const SHORTCUTS = {
  approve: { key: "return", modifiers: [] as Modifier[] },
  skip: { key: "escape", modifiers: [] as Modifier[] },
  allowlist: { key: "return", modifiers: ["shift"] as Modifier[] },
  /**
   * Glass force-submit over the queue (`ignoreQueuing`).
   * Plain Return queues while a run is in progress.
   */
  forceSubmit: {
    key: "return",
    modifiers: ["command"] as Modifier[],
  },
  /**
   * Glass Abort Chat (`glass.abortChat`): Ctrl+C when not in a terminal.
   */
  abort: {
    key: "c",
    modifiers: ["control"] as Modifier[],
  },
  /**
   * Open New Agent Chat. Glass primary is ⌘⇧L — Loom captures that globally.
   * Secondary is ⌘⇧I (VS Code key 3111).
   */
  newAgent: {
    key: "i",
    modifiers: ["command", "shift"] as Modifier[],
  },
  nextChat: { key: "down", modifiers: ["option"] as Modifier[] },
  prevChat: { key: "up", modifiers: ["option"] as Modifier[] },
  ptt: { key: "m", modifiers: ["control"] as Modifier[] },
  focusNextPart: {
    key: FOCUS_NEXT_PART_SHORTCUT.key,
    modifiers: [...FOCUS_NEXT_PART_SHORTCUT.modifiers] as Modifier[],
  },
  selectModel: {
    key: SELECT_MODEL_SHORTCUT.key,
    modifiers: [...SELECT_MODEL_SHORTCUT.modifiers] as Modifier[],
  },
} as const;

const CURSOR_APP = "Cursor";
const READY_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 300;
const SETTLE_MS = 300;
const FOCUS_POLL_MS = 50;
const FOCUS_CHANGE_TIMEOUT_MS = 900;
const FOCUS_COOLDOWN_MS = 800;
/**
 * Max Alt steps per direction. Cursor's chat list is linear (stalls at ends),
 * so on miss/stall we Alt the opposite way by exact step count to restore.
 */
const FOCUS_DIR_MAX = 40;

/** Bumped with each Focus Dial behavior change — check plugin logs. */
export const IDE_KEYS_BUILD = "0.1.46-f6-select-model";

let pttHeld = false;
let focusInFlight: Promise<boolean> | undefined;
let focusCooldownUntil = 0;

/**
 * Inject Cursor IDE shortcuts from the Stream Deck plugin process.
 *
 * PTT/Approve/Skip target the currently active Cursor chat.
 * Use {@link focusDialAgent} to switch IDE to the dial selection.
 */
export class PluginIdeKeys {
  async approve(): Promise<void> {
    await this.activateAnd(SHORTCUTS.approve);
  }

  async skip(): Promise<void> {
    await this.activateAnd(SHORTCUTS.skip);
  }

  async allowlist(): Promise<void> {
    await this.activateAnd(SHORTCUTS.allowlist);
  }

  /** Abort current turn and send the box (⌘↩ force-submit). */
  async interrupt(): Promise<void> {
    await this.activateAnd(SHORTCUTS.forceSubmit);
  }

  /** Stop the current Glass agent turn without sending (Ctrl+C). */
  async abort(): Promise<void> {
    await this.activateAnd(SHORTCUTS.abort);
  }

  /** Open a new Agent chat (⌘⇧I). */
  async newAgent(): Promise<void> {
    await this.activateAnd(SHORTCUTS.newAgent);
  }

  /**
   * Open Glass Select Model: F6 (blur editor) then ⌘' (`openModelPicker`).
   * Never types into chat. Never clicks coordinates.
   */
  async openModelPicker(): Promise<void> {
    await this.ensureCursorReady();
    const raised = await this.raiseAgentsWindow();
    await sleep(SETTLE_MS);
    await this.keystroke(SHORTCUTS.focusNextPart);
    await sleep(SETTLE_MS);
    streamDeck.logger.info(
      `openModelPicker build=${IDE_KEYS_BUILD} via=f6-cmd-quote ${raised}`,
    );
    await this.keystroke(SHORTCUTS.selectModel);
  }

  /**
   * Click Glass "Start Multitasking" in the queue tray (no keybinding).
   * @returns false when the tray button is not showing (empty queue).
   */
  async startMultitasking(): Promise<boolean> {
    await this.ensureCursorReady();
    const dump = await this.dumpCursorAx();
    if (!dump) {
      streamDeck.logger.warn("startMultitasking: AX dump miss");
      return false;
    }
    const matched = dump.hits.filter((h) =>
      hitMatchesNeedles(h, MULTITASK_NEEDLES),
    );
    const hit = pickNamedHit(matched, dump.win);
    streamDeck.logger.info(
      `startMultitasking build=${IDE_KEYS_BUILD} matched=${matched.length} hit=${hit?.name ?? "none"}`,
    );
    if (!hit) {
      return false;
    }
    const pt = clickCenter(hit);
    await this.clickAt(pt.x, pt.y);
    return true;
  }

  private async raiseAgentsWindow(): Promise<string> {
    try {
      const raw = await this.osascript(RAISE_AGENTS_JXA, {
        lang: "JavaScript",
        timeoutMs: 2_500,
        quiet: true,
      });
      return raw.slice(0, 180);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      streamDeck.logger.warn(`raiseAgents: ${message}`);
      return "raise-failed";
    }
  }

  private async dumpCursorAx(): Promise<
    ReturnType<typeof parseAxDump>
  > {
    try {
      const raw = await this.osascript(LIST_CURSOR_BUTTONS_JXA, {
        lang: "JavaScript",
        timeoutMs: 3_500,
        quiet: true,
      });
      return parseAxDump(raw);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      streamDeck.logger.warn(`AX dump failed: ${message}`);
      return undefined;
    }
  }

  private async clickAt(x: number, y: number): Promise<void> {
    const ix = Math.round(x);
    const iy = Math.round(y);
    await this.osascript(HID_CLICK_JXA, {
      lang: "JavaScript",
      timeoutMs: 2_000,
      args: [String(ix), String(iy)],
    });
  }

  /**
   * Switch Cursor Agents to the dial-selected chat.
   * Already on target → activate Cursor window only.
   * Learns Cursor's Alt-list order while searching; later presses use an
   * exact shortest jump when both agents are mapped.
   */
  async focusDialAgent(): Promise<boolean> {
    if (focusInFlight) {
      streamDeck.logger.info("focusDialAgent: waiting on in-flight switch");
      return focusInFlight;
    }

    const targetId =
      bridgeClient.getStatus().focusId ??
      bridgeClient.getStatus().agents[0]?.id;
    if (targetId) {
      const selected = await readSelectedAgentId();
      if (selected === targetId) {
        streamDeck.logger.info(
          `focusDialAgent: window only already=${targetId.slice(0, 8)}`,
        );
        await this.ensureCursorReady();
        return true;
      }
    }

    if (Date.now() < focusCooldownUntil) {
      streamDeck.logger.info("focusDialAgent: cooldown — skip");
      return (await readSelectedAgentId()) === targetId;
    }
    focusInFlight = this.focusDialAgentUnlocked().finally(() => {
      focusInFlight = undefined;
      focusCooldownUntil = Date.now() + FOCUS_COOLDOWN_MS;
    });
    return focusInFlight;
  }

  async pttStart(): Promise<void> {
    if (pttHeld) {
      return;
    }
    try {
      await this.ensureCursorReady();
      await this.keyDown(SHORTCUTS.ptt);
      pttHeld = true;
    } catch (err) {
      pttHeld = false;
      throw err;
    }
  }

  async pttEnd(): Promise<void> {
    if (!pttHeld) {
      return;
    }
    try {
      await this.keyUp(SHORTCUTS.ptt);
    } finally {
      pttHeld = false;
    }
  }

  /** Clear held-key state after Cursor restarts. */
  resetTransientState(): void {
    pttHeld = false;
    altAgentMap.clear();
  }

  private async focusDialAgentUnlocked(): Promise<boolean> {
    const status = bridgeClient.getStatus();
    const targetId = status.focusId ?? status.agents[0]?.id;
    if (!targetId) {
      streamDeck.logger.warn("focusDialAgent: no dial focusId");
      return false;
    }

    await this.ensureCursorReady();
    const startId = await readSelectedAgentId();
    streamDeck.logger.info(
      `focusDialAgent build=${IDE_KEYS_BUILD} target=${targetId.slice(0, 8)} before=${startId?.slice(0, 8) ?? "none"} map=${altAgentMap.length}`,
    );

    if (startId === targetId) {
      streamDeck.logger.info("focusDialAgent: window only after activate");
      return true;
    }

    if (!startId) {
      streamDeck.logger.warn("focusDialAgent: no glass.selectedAgent");
      return false;
    }

    // Mapped jump — no bottom→top thrash when we've seen both agents before.
    const mapped = altAgentMap.path(startId, targetId);
    if (mapped) {
      streamDeck.logger.info(
        `focusDialAgent: mapped ${mapped.dir}×${mapped.steps}`,
      );
      if (await this.jumpExact(targetId, startId, mapped.dir, mapped.steps)) {
        return true;
      }
      streamDeck.logger.warn("focusDialAgent: mapped jump missed — clear map");
      altAgentMap.clear();
    }

    const directions = this.searchOrder(startId, targetId);
    for (const dir of directions) {
      streamDeck.logger.info(`focusDialAgent: search ${dir}`);
      if (await this.searchDirection(targetId, startId, dir)) {
        return true;
      }
      const here = await readSelectedAgentId();
      if (here !== startId) {
        streamDeck.logger.warn(
          `focusDialAgent: not restored (now=${here?.slice(0, 8) ?? "none"})`,
        );
      }
    }

    streamDeck.logger.warn(
      `focusDialAgent: miss target=${targetId.slice(0, 8)} now=${(await readSelectedAgentId())?.slice(0, 8) ?? "none"} map=${altAgentMap.length}`,
    );
    return false;
  }

  /** Prefer mapped direction; else dial order; else next then prev. */
  private searchOrder(
    startId: string,
    targetId: string,
  ): Array<"next" | "prev"> {
    const mapped = altAgentMap.path(startId, targetId);
    if (mapped) {
      return [mapped.dir];
    }
    const startIdx = altAgentMap.indexOf(startId);
    const targetIdx = altAgentMap.indexOf(targetId);
    if (startIdx >= 0 && targetIdx < 0) {
      // Target not in the known segment yet — likely above the mapped suffix.
      return startIdx === 0 ? ["next", "prev"] : ["prev", "next"];
    }
    if (targetIdx >= 0 && startIdx < 0) {
      return ["next", "prev"];
    }

    const ids = bridgeClient.getStatus().agents.map((a) => a.id);
    const fromIdx = ids.indexOf(startId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
      const forward = (toIdx - fromIdx + ids.length) % ids.length;
      const backward = (fromIdx - toIdx + ids.length) % ids.length;
      return forward <= backward ? ["next", "prev"] : ["prev", "next"];
    }
    return ["next", "prev"];
  }

  /** Exact N steps using the learned map (or dial hint). */
  private async jumpExact(
    targetId: string,
    startId: string,
    dir: "next" | "prev",
    steps: number,
  ): Promise<boolean> {
    const forward = dir === "next" ? SHORTCUTS.nextChat : SHORTCUTS.prevChat;
    const back = dir === "next" ? SHORTCUTS.prevChat : SHORTCUTS.nextChat;
    let current: string | undefined = startId;
    const visited: string[] = [];
    for (let i = 0; i < steps; i++) {
      const from: string | undefined = current;
      await this.keystroke(forward);
      current = await waitForSelectedChange(from);
      streamDeck.logger.info(
        `focusDialAgent jump ${dir}#${i + 1} → ${current?.slice(0, 8) ?? "none"}`,
      );
      if (!current || current === from) {
        altAgentMap.recordWalk(startId, visited, dir);
        await this.undoSteps(back, visited.length);
        return false;
      }
      visited.push(current);
      if (current === targetId) {
        await sleep(SETTLE_MS);
        if ((await readSelectedAgentId()) === targetId) {
          altAgentMap.recordWalk(startId, visited, dir);
          streamDeck.logger.info(`focusDialAgent: matched jump ${dir}×${i + 1}`);
          return true;
        }
        await this.undoSteps(back, visited.length);
        return false;
      }
    }
    await sleep(SETTLE_MS);
    altAgentMap.recordWalk(startId, visited, dir);
    if ((await readSelectedAgentId()) === targetId) {
      streamDeck.logger.info(`focusDialAgent: matched jump ${dir}×${steps}`);
      return true;
    }
    await this.undoSteps(back, visited.length);
    return false;
  }

  /**
   * Walk `dir` until target, list end (stall), wrap to start, or cap.
   * Records the Alt-list segment into {@link altAgentMap}.
   * On miss, undo with the opposite key × successful steps.
   */
  private async searchDirection(
    targetId: string,
    startId: string,
    dir: "next" | "prev",
  ): Promise<boolean> {
    const forward = dir === "next" ? SHORTCUTS.nextChat : SHORTCUTS.prevChat;
    const back = dir === "next" ? SHORTCUTS.prevChat : SHORTCUTS.nextChat;
    let current: string | undefined = await readSelectedAgentId();
    if (current !== startId) {
      streamDeck.logger.warn(
        `focusDialAgent: search ${dir} expected start=${startId.slice(0, 8)} have=${current?.slice(0, 8) ?? "none"}`,
      );
    }

    const visited: string[] = [];
    for (let i = 0; i < FOCUS_DIR_MAX; i++) {
      const from: string | undefined = current;
      await this.keystroke(forward);
      current = await waitForSelectedChange(from);
      streamDeck.logger.info(
        `focusDialAgent ${dir}#${i + 1} → ${current?.slice(0, 8) ?? "none"}`,
      );

      if (!current || current === from) {
        altAgentMap.recordWalk(startId, visited, dir);
        streamDeck.logger.info(
          `focusDialAgent: ${dir} end/stall after ${visited.length} — undo (map=${altAgentMap.length})`,
        );
        await this.undoSteps(back, visited.length);
        return false;
      }

      visited.push(current);

      if (current === targetId) {
        await sleep(SETTLE_MS);
        if ((await readSelectedAgentId()) === targetId) {
          altAgentMap.recordWalk(startId, visited, dir);
          streamDeck.logger.info(
            `focusDialAgent: matched ${dir}×${visited.length} map=${altAgentMap.length}`,
          );
          return true;
        }
        streamDeck.logger.warn("focusDialAgent: false match — undo");
        altAgentMap.recordWalk(startId, visited, dir);
        await this.undoSteps(back, visited.length);
        return false;
      }

      if (current === startId) {
        altAgentMap.recordWalk(startId, visited, dir);
        streamDeck.logger.info(`focusDialAgent: ${dir} wrapped home`);
        return false;
      }
    }

    altAgentMap.recordWalk(startId, visited, dir);
    streamDeck.logger.warn(
      `focusDialAgent: ${dir} cap — undo×${visited.length}`,
    );
    await this.undoSteps(back, visited.length);
    return false;
  }

  /** Replay `steps` opposite keystrokes to restore the pre-search agent. */
  private async undoSteps(back: Shortcut, steps: number): Promise<void> {
    if (steps <= 0) {
      return;
    }
    let current: string | undefined = await readSelectedAgentId();
    for (let i = 0; i < steps; i++) {
      const from: string | undefined = current;
      await this.keystroke(back);
      current = await waitForSelectedChange(from);
      if (!current || current === from) {
        streamDeck.logger.warn(
          `focusDialAgent: undo stalled at ${i}/${steps} now=${current?.slice(0, 8) ?? "none"}`,
        );
        return;
      }
    }
    streamDeck.logger.info(
      `focusDialAgent: undone ×${steps} now=${current?.slice(0, 8) ?? "none"}`,
    );
  }

  private async activateAnd(shortcut: Shortcut): Promise<void> {
    await this.ensureCursorReady();
    await this.keystroke(shortcut);
  }

  private async ensureCursorReady(): Promise<void> {
    await retryAsync(
      async () => {
        if (!(await this.isCursorRunning())) {
          streamDeck.logger.info("Cursor not running — launching");
          await execFileAsync("open", ["-a", CURSOR_APP]);
        }
        await this.osascript(
          `tell application "${CURSOR_APP}" to activate`,
        );
        await sleep(SETTLE_MS);
        if (!(await this.isCursorRunning())) {
          throw new Error("Cursor exited during activate (likely restarting)");
        }
      },
      {
        attempts: Math.ceil(READY_TIMEOUT_MS / RETRY_DELAY_MS),
        delayMs: RETRY_DELAY_MS,
        timeoutMs: READY_TIMEOUT_MS,
        onError: (err, attempt) => {
          const message = err instanceof Error ? err.message : String(err);
          streamDeck.logger.warn(
            `waiting for Cursor (attempt ${attempt}): ${message}`,
          );
        },
      },
    );
  }

  private async isCursorRunning(): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync("osascript", [
        "-e",
        `application "${CURSOR_APP}" is running`,
      ]);
      return stdout.trim().toLowerCase() === "true";
    } catch {
      return false;
    }
  }

  private async keystroke(shortcut: Shortcut): Promise<void> {
    const using = usingClause(shortcut.modifiers ?? []);
    const code = keyCode(shortcut.key);
    if (code != null) {
      await this.osascript(
        `tell application "System Events" to key code ${code}${using}`,
      );
      return;
    }
    await this.osascript(
      `tell application "System Events" to keystroke ${keyLiteral(shortcut.key)}${using}`,
    );
  }

  private async keyDown(shortcut: Shortcut): Promise<void> {
    const lines = [
      'tell application "System Events"',
      ...(shortcut.modifiers ?? []).map((m) => `key down ${m}`),
      `key down ${keyLiteral(shortcut.key)}`,
      "end tell",
    ];
    await this.osascript(lines.join("\n"));
  }

  private async keyUp(shortcut: Shortcut): Promise<void> {
    const mods = [...(shortcut.modifiers ?? [])].reverse();
    const lines = [
      'tell application "System Events"',
      `key up ${keyLiteral(shortcut.key)}`,
      ...mods.map((m) => `key up ${m}`),
      "end tell",
    ];
    await this.osascript(lines.join("\n"));
  }

  private async osascript(
    source: string,
    opts?: {
      lang?: "JavaScript";
      timeoutMs?: number;
      quiet?: boolean;
      args?: string[];
    },
  ): Promise<string> {
    const args =
      opts?.lang === "JavaScript"
        ? ["-l", "JavaScript", "-e", source]
        : ["-e", source];
    if (opts?.args?.length) {
      args.push("--", ...opts.args);
    }
    try {
      const { stdout } = await execFileAsync("osascript", args, {
        timeout: opts?.timeoutMs ?? 8_000,
      });
      return stdout.trim();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!opts?.quiet) {
        streamDeck.logger.error(`keystroke failed: ${message}`);
      }
      throw err;
    }
  }
}

export const pluginIdeKeys = new PluginIdeKeys();

/**
 * Wait until `glass.selectedAgent` differs from `from`, or timeout.
 */
export async function waitForSelectedChange(
  from: string | undefined,
  timeoutMs: number = FOCUS_CHANGE_TIMEOUT_MS,
): Promise<string | undefined> {
  const deadline = Date.now() + timeoutMs;
  let last = from;
  while (Date.now() < deadline) {
    await sleep(FOCUS_POLL_MS);
    const next = await readSelectedAgentId();
    if (next !== from) {
      return next;
    }
    last = next;
  }
  return last;
}

export async function readSelectedAgentId(
  dbPath: string = join(
    homedir(),
    "Library/Application Support/Cursor/User/globalStorage/state.vscdb",
  ),
): Promise<string | undefined> {
  const script = `
import sqlite3, sys
path = sys.argv[1]
try:
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    row = con.execute(
        "SELECT value FROM ItemTable WHERE key = ?",
        ("cursor/glass.selectedAgent",),
    ).fetchone()
    con.close()
    if not row or row[0] is None:
        sys.exit(0)
    raw = row[0]
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8", "replace")
    text = str(raw).strip().strip('"')
    if text:
        print(text, end="")
except Exception:
    sys.exit(0)
`;
  try {
    const { stdout } = await execFileAsync("python3", ["-c", script, dbPath], {
      timeout: 2_000,
    });
    const id = stdout.trim();
    return id.length > 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

function usingClause(modifiers: Modifier[]): string {
  if (modifiers.length === 0) {
    return "";
  }
  return ` using {${modifiers.map((m) => `${m} down`).join(", ")}}`;
}

function keyCode(key: string): number | undefined {
  const codes: Record<string, number> = {
    left: 123,
    right: 124,
    down: 125,
    up: 126,
    escape: 53,
    return: 36,
    enter: 36,
    "'": 39,
    f6: 97,
    c: 8,
    i: 34,
  };
  return codes[key.toLowerCase()] ?? codes[key];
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
