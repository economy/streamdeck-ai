import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { defaultCursorStateDbPath } from "./cursor-local-session.js";
import { loadSelectedAgentId } from "./ide-composers.js";

const REACTIVE_STORAGE_KEY =
  "src.vs.platform.reactivestorage.browser.reactiveStorageServiceImpl.persistentStorage.applicationUser";

/** Default dial allowlist — typical Glass-enabled set (override via `modelCycle`). */
export const DEFAULT_MODEL_CYCLE = [
  "grok-4.6",
  "grok-4.5",
  "composer-2.5",
  "claude-opus-5",
  "gpt-5.6-sol",
] as const;

export type ModelSnap = {
  modelId?: string;
  modelLabel?: string;
  modelPendingId?: string;
  modelPendingLabel?: string;
};

type CatalogEntry = {
  name?: string;
  clientDisplayName?: string;
  tooltipData?: { markdownContent?: string; primaryText?: string };
};

/**
 * Mirrors Cursor's current + dial-pending model for the Model encoder.
 */
export class IdeModelMirror {
  private catalog = new Map<string, string>();
  private liveId: string | undefined;
  private pendingId: string | undefined;
  /** Once the user rotates the dial, stop auto-tracking live until applied. */
  private userCycled = false;
  private allowlist: string[] = [...DEFAULT_MODEL_CYCLE];
  private timer: NodeJS.Timeout | undefined;
  private onChange: (() => void) | undefined;

  constructor(
    private readonly dbPath: string = defaultCursorStateDbPath(),
    private readonly pollMs: number = 2_000,
  ) {}

  setOnChange(handler: () => void): void {
    this.onChange = handler;
  }

  setModelCycle(ids: string[]): void {
    this.allowlist = ids.length > 0 ? [...ids] : [...DEFAULT_MODEL_CYCLE];
    this.syncPendingToCycle();
  }

  start(): void {
    this.refresh();
    this.timer = setInterval(() => this.refresh(), this.pollMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  refresh(): void {
    const prev = this.snapshot();
    this.reloadCatalogAndLive();
    this.syncPendingToCycle();
    const next = this.snapshot();
    if (
      prev.modelId !== next.modelId ||
      prev.modelLabel !== next.modelLabel ||
      prev.modelPendingId !== next.modelPendingId ||
      prev.modelPendingLabel !== next.modelPendingLabel
    ) {
      this.onChange?.();
    }
  }

  cycle(delta: number): void {
    const list = this.effectiveCycle();
    if (list.length === 0) {
      return;
    }
    const current = this.pendingId ?? this.liveId ?? list[0]!;
    let idx = list.indexOf(current);
    if (idx < 0) {
      idx = 0;
    }
    const next =
      (idx + delta + list.length * 10) % list.length;
    this.pendingId = list[next];
    this.userCycled = true;
    this.onChange?.();
  }

  /**
   * Model id to apply on dial press (pending selection, else live).
   */
  applyTargetId(): string | undefined {
    return this.pendingId ?? this.liveId;
  }

  /**
   * Hold the dial on the pending model and open the IDE picker (plugin side).
   *
   * Do not write Cursor's state DB — Glass keeps the chat model in memory, so
   * a disk write made the dial report "live" while the IDE still showed the
   * old model.
   */
  apply(): boolean {
    const modelId = this.applyTargetId();
    if (!modelId) {
      this.onChange?.();
      return false;
    }
    this.pendingId = modelId;
    this.userCycled = true;
    console.log(
      `[streamdeck-ai] model press → ${modelId} (waiting for IDE to match)`,
    );
    this.onChange?.();
    return true;
  }

  snapshot(): ModelSnap {
    const liveId = this.liveId;
    const pendingId = this.pendingId;
    return {
      ...(liveId
        ? {
            modelId: liveId,
            modelLabel: this.labelFor(liveId),
          }
        : {}),
      ...(pendingId
        ? {
            modelPendingId: pendingId,
            modelPendingLabel: this.labelFor(pendingId),
          }
        : {}),
    };
  }

  private effectiveCycle(): string[] {
    if (this.catalog.size === 0) {
      return this.allowlist;
    }
    const filtered = this.allowlist.filter((id) => this.catalog.has(id));
    return filtered.length > 0 ? filtered : [...this.catalog.keys()].slice(0, 8);
  }

  private syncPendingToCycle(): void {
    const list = this.effectiveCycle();
    if (list.length === 0) {
      return;
    }
    // User applied (or switched in Cursor) — resume tracking live.
    if (
      this.userCycled &&
      this.liveId &&
      this.pendingId &&
      this.liveId === this.pendingId
    ) {
      this.userCycled = false;
    }
    if (!this.userCycled) {
      this.pendingId =
        (this.liveId && list.includes(this.liveId) ? this.liveId : list[0]) ??
        undefined;
      return;
    }
    if (!this.pendingId || !list.includes(this.pendingId)) {
      this.pendingId =
        (this.liveId && list.includes(this.liveId) ? this.liveId : list[0]) ??
        undefined;
      this.userCycled = false;
    }
  }

  private labelFor(id: string): string {
    return this.catalog.get(id) ?? prettifyModelId(id);
  }

  private reloadCatalogAndLive(): void {
    const prevLive = this.liveId;
    const blob = loadReactiveStorage(this.dbPath);
    this.catalog = parseCatalog(blob);
    const selected = loadSelectedAgentId(this.dbPath);
    // Prefer the open chat only. Global composer default is for new chats and
    // was previously polluted by dial "apply", which lied about live state.
    const fromChat = selected
      ? loadComposerModelId(this.dbPath, selected)
      : undefined;
    this.liveId =
      fromChat ?? (selected ? undefined : readGlobalComposerModelId(blob));
    // User changed the model in Cursor — follow IDE, drop dial pending.
    if (
      this.userCycled &&
      this.liveId &&
      prevLive &&
      this.liveId !== prevLive
    ) {
      this.userCycled = false;
    }
  }
}

export function prettifyModelId(id: string): string {
  if (id === "default") {
    return "Auto";
  }
  return id
    .replace(/^claude-/, "")
    .replace(/^gpt-/, "GPT-")
    .replace(/^gemini-/, "Gemini ")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseCatalog(blob: Record<string, unknown> | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!blob) {
    return map;
  }
  const raw = blob.availableDefaultModels2;
  if (!Array.isArray(raw)) {
    return map;
  }
  for (const entry of raw) {
    if (typeof entry === "string") {
      map.set(entry, prettifyModelId(entry));
      continue;
    }
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const e = entry as CatalogEntry;
    const id = e.name;
    if (!id) {
      continue;
    }
    const fromTooltip = e.tooltipData?.markdownContent?.match(
      /\*\*([^*]+)\*\*/,
    )?.[1];
    const label =
      e.clientDisplayName?.trim() ||
      e.tooltipData?.primaryText?.trim() ||
      fromTooltip?.trim() ||
      prettifyModelId(id);
    map.set(id, label);
  }
  return map;
}

function readGlobalComposerModelId(
  blob: Record<string, unknown> | undefined,
): string | undefined {
  const ai = blob?.aiSettings;
  if (!ai || typeof ai !== "object") {
    return undefined;
  }
  const modelConfig = (ai as { modelConfig?: { composer?: unknown } })
    .modelConfig?.composer;
  return modelIdFromConfig(modelConfig);
}

function loadComposerModelId(
  dbPath: string,
  composerId: string,
): string | undefined {
  if (!existsSync(dbPath)) {
    return undefined;
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db
      .prepare("SELECT value FROM cursorDiskKV WHERE key = ?")
      .get(`composerData:${composerId}`) as { value?: unknown } | undefined;
    if (row?.value == null) {
      return undefined;
    }
    const raw =
      typeof row.value === "string"
        ? row.value
        : Buffer.isBuffer(row.value)
          ? row.value.toString("utf8")
          : String(row.value);
    const data = JSON.parse(raw) as { modelConfig?: unknown };
    return modelIdFromConfig(data.modelConfig);
  } catch {
    return undefined;
  } finally {
    db?.close();
  }
}

function modelIdFromConfig(modelConfig: unknown): string | undefined {
  if (!modelConfig || typeof modelConfig !== "object") {
    return undefined;
  }
  const cfg = modelConfig as {
    modelName?: string;
    selectedModels?: Array<{ modelId?: string }>;
  };
  const selected = cfg.selectedModels?.[0]?.modelId?.trim();
  if (selected) {
    return selected;
  }
  const name = cfg.modelName?.trim();
  return name && name.length > 0 ? name : undefined;
}

function loadReactiveStorage(
  dbPath: string,
): Record<string, unknown> | undefined {
  if (!existsSync(dbPath)) {
    return undefined;
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db
      .prepare("SELECT value FROM ItemTable WHERE key = ?")
      .get(REACTIVE_STORAGE_KEY) as { value?: unknown } | undefined;
    if (row?.value == null) {
      return undefined;
    }
    const raw =
      typeof row.value === "string"
        ? row.value
        : Buffer.isBuffer(row.value)
          ? row.value.toString("utf8")
          : String(row.value);
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return undefined;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return undefined;
  } finally {
    db?.close();
  }
}
