import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { retryAsync } from "./retry.js";

const execFileAsync = promisify(execFile);

export type CursorLifecycleOptions = {
  appName: string;
  /** How long to wait for Cursor after a restart/update. */
  readyTimeoutMs?: number;
  retryDelayMs?: number;
  settleMs?: number;
  /** Launch Cursor via `open -a` if it is not running. */
  launchIfNeeded?: boolean;
};

/**
 * Waits for Cursor to be running and activatable — survives restarts/updates.
 */
export async function ensureCursorReady(
  options: CursorLifecycleOptions,
): Promise<void> {
  const appName = options.appName;
  const timeoutMs = options.readyTimeoutMs ?? 15_000;
  const delayMs = options.retryDelayMs ?? 300;
  const settleMs = options.settleMs ?? 150;
  const launchIfNeeded = options.launchIfNeeded ?? true;

  await retryAsync(
    async () => {
      const running = await isAppRunning(appName);
      if (!running) {
        if (!launchIfNeeded) {
          throw new Error(`${appName} is not running`);
        }
        await launchApp(appName);
      }
      await activateApp(appName);
      await sleep(settleMs);
      if (!(await isAppRunning(appName))) {
        throw new Error(`${appName} exited during activate`);
      }
    },
    {
      attempts: Math.max(3, Math.ceil(timeoutMs / delayMs)),
      delayMs,
      timeoutMs,
    },
  );
}

export async function isAppRunning(appName: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync("osascript", [
      "-e",
      `application "${escapeApple(appName)}" is running`,
    ]);
    return stdout.trim().toLowerCase() === "true";
  } catch {
    return false;
  }
}

async function launchApp(appName: string): Promise<void> {
  await execFileAsync("open", ["-a", appName]);
}

async function activateApp(appName: string): Promise<void> {
  await execFileAsync("osascript", [
    "-e",
    `tell application "${escapeApple(appName)}" to activate`,
  ]);
}

function escapeApple(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
