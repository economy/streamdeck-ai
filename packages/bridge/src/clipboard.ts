import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface ClipboardReader {
  readText(): Promise<string>;
}

/**
 * Reads the macOS general pasteboard via `pbpaste`.
 */
export class MacOsClipboardReader implements ClipboardReader {
  async readText(): Promise<string> {
    const { stdout } = await execFileAsync("pbpaste", []);
    return stdout.trim();
  }
}
