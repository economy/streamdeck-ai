import type { UsageFocus, UsageSnap, UsageState } from "@streamdeck-ai/shared";

import type { BridgeConfig } from "./config.js";
import { resolveSessionToken, updateConfigFile } from "./config.js";
import { readCursorSessionToken } from "./cursor-local-session.js";

export interface UsageFetcher {
  fetchSummary(token: string): Promise<UsageSnap | null>;
}

type UsageSummaryBody = {
  individualUsage?: {
    plan?: {
      used?: number;
      limit?: number;
      autoPercentUsed?: number;
      apiPercentUsed?: number;
      totalPercentUsed?: number;
    };
    onDemand?: { used?: number; limit?: number };
  };
  membershipType?: string;
  autoModelSelectedDisplayMessage?: string;
  namedModelSelectedDisplayMessage?: string;
};

const USAGE_FOCUS_ORDER: UsageFocus[] = ["auto", "api", "total"];

/**
 * Fetches Cursor personal usage-summary using a session cookie.
 * Best-effort and optional — never blocks deck controls.
 */
export class DashboardUsageFetcher implements UsageFetcher {
  async fetchSummary(token: string): Promise<UsageSnap | null> {
    const response = await fetch("https://cursor.com/api/usage-summary", {
      headers: {
        cookie: `WorkosCursorSessionToken=${token}`,
        origin: "https://cursor.com",
      },
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as UsageSummaryBody;
    const plan = body.individualUsage?.plan;
    const used = plan?.used ?? 0;
    const limit = plan?.limit ?? null;
    const autoPercent = clampPercent(plan?.autoPercentUsed);
    const apiPercent = clampPercent(plan?.apiPercentUsed);
    const totalPercent =
      clampPercent(plan?.totalPercentUsed) ??
      (limit && limit > 0
        ? Math.min(100, Math.round((used / limit) * 100))
        : null);
    return {
      used,
      limit,
      label: body.membershipType ?? "plan",
      percent: totalPercent,
      autoPercent,
      apiPercent,
      totalPercent,
      focus: "auto",
    };
  }
}

/**
 * Polls usage when credentials exist; otherwise reports null.
 */
export class UsageService {
  private usage: UsageSnap | null = null;
  private usageState: UsageState = "missing_token";
  private detail = false;
  private focus: UsageFocus = "auto";
  private timer: NodeJS.Timeout | undefined;
  private onChange: (() => void) | undefined;

  constructor(
    private readonly config: BridgeConfig,
    private readonly fetcher: UsageFetcher = new DashboardUsageFetcher(),
    private readonly tokenResolver: () => string | undefined = resolveSessionToken,
  ) {}

  setOnChange(handler: () => void): void {
    this.onChange = handler;
  }

  getUsage(): UsageSnap | null {
    if (!this.usage) {
      return null;
    }
    return withFocus(this.usage, this.focus, this.detail);
  }

  getUsageState(): UsageState {
    return this.usageState;
  }

  isDetail(): boolean {
    return this.detail;
  }

  getFocus(): UsageFocus {
    return this.focus;
  }

  toggleDetail(): void {
    this.detail = !this.detail;
    this.onChange?.();
  }

  /** Rotate which usage bucket drives the dial bar (auto → api → total). */
  cycleFocus(delta: number = 1): void {
    const idx = USAGE_FOCUS_ORDER.indexOf(this.focus);
    const next =
      (idx + delta + USAGE_FOCUS_ORDER.length * 10) % USAGE_FOCUS_ORDER.length;
    this.focus = USAGE_FOCUS_ORDER[next] ?? "auto";
    this.onChange?.();
  }

  /**
   * Force-read Cursor IDE login from state.vscdb, persist for restarts, refresh.
   * @returns true when a local session was found and usage fetch succeeded.
   */
  async linkFromCursorLocal(): Promise<boolean> {
    const token = readCursorSessionToken();
    if (!token) {
      this.usage = null;
      this.usageState = "missing_token";
      this.onChange?.();
      return false;
    }
    updateConfigFile({ cursorSessionToken: token });
    await this.refresh();
    return this.usageState === "ready";
  }

  start(): void {
    void this.refresh();
    this.timer = setInterval(() => {
      void this.refresh();
    }, this.config.usagePollMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async refresh(): Promise<void> {
    // Re-read each poll so `task auth-usage` can link without restarting the bridge.
    const token = this.tokenResolver() ?? this.config.cursorSessionToken;
    if (!token) {
      const changed =
        this.usage !== null || this.usageState !== "missing_token";
      this.usage = null;
      this.usageState = "missing_token";
      if (changed) {
        this.onChange?.();
      }
      return;
    }
    try {
      const next = await this.fetcher.fetchSummary(token);
      if (next == null) {
        if (this.usageState !== "fetch_failed" || this.usage !== null) {
          this.usage = null;
          this.usageState = "fetch_failed";
          this.onChange?.();
        }
        return;
      }
      if (!usageEquals(this.usage, next) || this.usageState !== "ready") {
        this.usage = next;
        this.usageState = "ready";
        this.onChange?.();
      }
    } catch {
      if (this.usageState !== "fetch_failed") {
        this.usageState = "fetch_failed";
        this.onChange?.();
      }
    }
  }
}

function withFocus(
  snap: UsageSnap,
  focus: UsageFocus,
  detail: boolean,
): UsageSnap {
  const autoPercent = snap.autoPercent ?? null;
  const apiPercent = snap.apiPercent ?? null;
  const totalPercent = snap.totalPercent ?? snap.percent ?? null;
  const percent =
    focus === "auto"
      ? autoPercent
      : focus === "api"
        ? apiPercent
        : totalPercent;
  const focusLabel =
    focus === "auto" ? "auto" : focus === "api" ? "api" : "total";
  return {
    ...snap,
    autoPercent,
    apiPercent,
    totalPercent,
    focus,
    percent,
    label: detail
      ? `${snap.label} ${Math.round(snap.used)}${snap.limit != null ? `/${snap.limit}` : ""}`
      : focusLabel,
  };
}

function clampPercent(value: number | undefined): number | null {
  if (value == null || Number.isNaN(value)) {
    return null;
  }
  // Keep one decimal so auto vs api don't both collapse to "2%".
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}

function usageEquals(
  a: UsageSnap | null,
  b: UsageSnap | null,
): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    a.used === b.used &&
    a.limit === b.limit &&
    a.label === b.label &&
    a.autoPercent === b.autoPercent &&
    a.apiPercent === b.apiPercent &&
    a.totalPercent === b.totalPercent
  );
}
