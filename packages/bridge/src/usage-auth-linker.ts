import { updateConfigFile } from "./config.js";
import { MacOsClipboardReader, type ClipboardReader } from "./clipboard.js";
import { normalizeSessionToken } from "./session-token.js";
import {
  DashboardUsageFetcher,
  type UsageFetcher,
} from "./usage-service.js";

export type LinkResult = {
  ok: true;
  label?: string;
  percent?: number | null;
};

/**
 * Verifies a session cookie against Cursor usage-summary and persists it.
 */
export class UsageAuthLinker {
  constructor(
    private readonly fetcher: UsageFetcher = new DashboardUsageFetcher(),
    private readonly clipboard: ClipboardReader = new MacOsClipboardReader(),
    private readonly save: (token: string) => void = (token) =>
      updateConfigFile({ cursorSessionToken: token }),
  ) {}

  async linkToken(raw: string): Promise<LinkResult> {
    const token = normalizeSessionToken(raw);
    if (!token) {
      throw new Error("Clipboard/paste was empty after cleanup.");
    }
    const summary = await this.fetcher.fetchSummary(token);
    if (!summary) {
      throw new Error(
        "Cursor rejected that token. Copy WorkosCursorSessionToken again while logged in.",
      );
    }
    this.save(token);
    return {
      ok: true,
      label: summary.label,
      percent: summary.percent,
    };
  }

  async linkFromClipboard(): Promise<LinkResult> {
    return this.linkToken(await this.clipboard.readText());
  }
}
