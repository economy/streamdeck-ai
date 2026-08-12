import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import {
  countsFromAgents,
  type AgentSnap,
  type AgentStatus,
} from "@streamdeck-ai/shared";
import { z } from "zod";

import { defaultCursorStateDbPath } from "./cursor-local-session.js";

const ComposerHeaderSchema = z
  .object({
    composerId: z.string().min(1),
    name: z.string().optional(),
    subtitle: z.string().optional(),
    lastUpdatedAt: z.number().optional(),
    createdAt: z.number().optional(),
    hasBlockingPendingActions: z.boolean().optional(),
    hasUnreadMessages: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    isDraft: z.boolean().optional(),
  })
  .passthrough();

const HeadersFileSchema = z.object({
  allComposers: z.array(ComposerHeaderSchema).default([]),
});

export type ComposerHeader = z.infer<typeof ComposerHeaderSchema>;

export const IDE_RUNNING_WINDOW_MS = 180_000;
export const IDE_AGENT_LIMIT = 24;

export type TranscriptSession = {
  id: string;
  projectSlug: string;
  mtimeMs: number;
  name: string;
};

export type WorkspaceOption = {
  slug: string;
  label: string;
};

/**
 * Loads IDE composer headers (enrichment only — often stale for live Agents window chats).
 */
export function loadComposerHeaders(
  dbPath: string = defaultCursorStateDbPath(),
): ComposerHeader[] {
  if (!existsSync(dbPath)) {
    return [];
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db
      .prepare("SELECT value FROM ItemTable WHERE key = ?")
      .get("composer.composerHeaders") as { value?: unknown } | undefined;
    if (row?.value == null) {
      return [];
    }
    const raw =
      typeof row.value === "string"
        ? row.value
        : Buffer.isBuffer(row.value)
          ? row.value.toString("utf8")
          : String(row.value);
    return HeadersFileSchema.parse(JSON.parse(raw)).allComposers;
  } catch (err) {
    console.error(
      "[streamdeck-ai] failed to read IDE composers:",
      err instanceof Error ? err.message : err,
    );
    return [];
  } finally {
    db?.close();
  }
}

/** Currently focused Agents-window chat id (`cursor/glass.selectedAgent`). */
export function loadSelectedAgentId(
  dbPath: string = defaultCursorStateDbPath(),
): string | undefined {
  if (!existsSync(dbPath)) {
    return undefined;
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db
      .prepare("SELECT value FROM ItemTable WHERE key = ?")
      .get("cursor/glass.selectedAgent") as { value?: unknown } | undefined;
    if (row?.value == null) {
      return undefined;
    }
    const raw =
      typeof row.value === "string"
        ? row.value
        : Buffer.isBuffer(row.value)
          ? row.value.toString("utf8")
          : String(row.value);
    const trimmed = raw.trim().replace(/^"|"$/g, "");
    return trimmed.length > 0 ? trimmed : undefined;
  } catch {
    return undefined;
  } finally {
    db?.close();
  }
}

export function defaultProjectsRoot(): string {
  return join(homedir(), ".cursor", "projects");
}

/** Encode an absolute folder path the way Cursor names `~/.cursor/projects` slugs. */
export function pathToProjectSlug(fsPath: string): string {
  const normalized = fsPath.replace(/\\/g, "/").replace(/\/+$/, "");
  return normalized.replace(/^\//, "").replace(/\//g, "-");
}

/**
 * Map project slug → real folder path using Cursor workspaceStorage.
 */
export function loadWorkspacePathsBySlug(
  workspaceStorageRoot?: string,
): Map<string, string> {
  const root =
    workspaceStorageRoot ??
    (process.platform === "darwin"
      ? join(
          homedir(),
          "Library/Application Support/Cursor/User/workspaceStorage",
        )
      : join(homedir(), ".config/Cursor/User/workspaceStorage"));
  const map = new Map<string, string>();
  if (!existsSync(root)) {
    return map;
  }
  for (const id of readdirSync(root)) {
    const file = join(root, id, "workspace.json");
    if (!existsSync(file)) {
      continue;
    }
    try {
      const raw = JSON.parse(readFileSync(file, "utf8")) as {
        folder?: string;
        workspace?: string;
      };
      const uri = raw.folder ?? raw.workspace;
      if (!uri?.startsWith("file://")) {
        continue;
      }
      const fsPath = decodeURIComponent(uri.replace("file://", ""));
      map.set(pathToProjectSlug(fsPath), fsPath);
    } catch {
      // ignore bad workspace.json
    }
  }
  return map;
}

/** Human label for a Cursor project slug (prefer real folder basename). */
export function labelForProjectSlug(
  slug: string,
  pathsBySlug: Map<string, string> = new Map(),
): string {
  if (!slug || slug === "empty-window") {
    return "empty";
  }
  const fsPath = pathsBySlug.get(slug);
  if (fsPath) {
    return basename(fsPath).slice(0, 22);
  }
  const docs = slug.indexOf("Documents-");
  if (docs >= 0) {
    return slug.slice(docs + "Documents-".length).slice(0, 22);
  }
  return slug.slice(-22);
}

export type ComposerMeta = {
  name?: string;
  subtitle?: string;
  status?: string;
  hasUnreadMessages?: boolean;
};

/**
 * Loads IDE overview titles from `cursorDiskKV` composerData rows.
 */
export function loadComposerMetaById(
  ids: readonly string[],
  dbPath: string = defaultCursorStateDbPath(),
): Map<string, ComposerMeta> {
  const out = new Map<string, ComposerMeta>();
  if (ids.length === 0 || !existsSync(dbPath)) {
    return out;
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const stmt = db.prepare(
      "SELECT value FROM cursorDiskKV WHERE key = ?",
    );
    for (const id of ids) {
      const row = stmt.get(`composerData:${id}`) as
        | { value?: unknown }
        | undefined;
      if (row?.value == null) {
        continue;
      }
      const raw =
        typeof row.value === "string"
          ? row.value
          : Buffer.isBuffer(row.value)
            ? row.value.toString("utf8")
            : String(row.value);
      try {
        const data = JSON.parse(raw) as {
          name?: string;
          subtitle?: string;
          status?: string;
          hasUnreadMessages?: boolean;
        };
        out.set(id, {
          ...(data.name ? { name: data.name } : {}),
          ...(data.subtitle ? { subtitle: data.subtitle } : {}),
          ...(data.status ? { status: data.status } : {}),
          ...(data.hasUnreadMessages != null
            ? { hasUnreadMessages: data.hasUnreadMessages }
            : {}),
        });
      } catch {
        // ignore malformed composerData
      }
    }
  } catch (err) {
    console.error(
      "[streamdeck-ai] failed to read composerData titles:",
      err instanceof Error ? err.message : err,
    );
  } finally {
    db?.close();
  }
  return out;
}

/**
 * Scans Cursor project dirs under ~/.cursor/projects for agent-transcripts.
 */
export function scanTranscriptSessions(
  projectsRoot: string = defaultProjectsRoot(),
  limit: number = 80,
): TranscriptSession[] {
  if (!existsSync(projectsRoot)) {
    return [];
  }
  const found: TranscriptSession[] = [];
  for (const projectSlug of readdirSync(projectsRoot)) {
    const transcriptsDir = join(projectsRoot, projectSlug, "agent-transcripts");
    if (!existsSync(transcriptsDir)) {
      continue;
    }
    let sessionDirs: string[] = [];
    try {
      sessionDirs = readdirSync(transcriptsDir);
    } catch {
      continue;
    }
    for (const sessionId of sessionDirs) {
      const file = join(transcriptsDir, sessionId, `${sessionId}.jsonl`);
      if (!existsSync(file)) {
        // subagent / alternate naming
        const altDir = join(transcriptsDir, sessionId);
        try {
          const jsonl = readdirSync(altDir).find((n) => n.endsWith(".jsonl"));
          if (!jsonl) {
            continue;
          }
          const alt = join(altDir, jsonl);
          const st = statSync(alt);
          found.push({
            id: sessionId,
            projectSlug,
            mtimeMs: st.mtimeMs,
            name: nameFromTranscriptFile(alt, sessionId),
          });
        } catch {
          // ignore
        }
        continue;
      }
      try {
        const st = statSync(file);
        found.push({
          id: sessionId,
          projectSlug,
          mtimeMs: st.mtimeMs,
          name: nameFromTranscriptFile(file, sessionId),
        });
      } catch {
        // ignore
      }
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit);
}

export function nameFromTranscriptFile(path: string, fallbackId: string): string {
  try {
    const text = readFileSync(path, "utf8");
    const lines = text.split("\n").slice(0, 30);
    for (const line of lines) {
      if (!line.trim()) {
        continue;
      }
      const row = JSON.parse(line) as {
        role?: string;
        message?: { content?: unknown };
      };
      if (row.role !== "user") {
        continue;
      }
      const extracted = extractUserText(row.message?.content);
      if (extracted) {
        return extracted.slice(0, 28);
      }
    }
  } catch {
    // fall through
  }
  return fallbackId.slice(0, 8);
}

function extractUserText(content: unknown): string | undefined {
  let raw = "";
  if (typeof content === "string") {
    raw = content;
  } else if (Array.isArray(content)) {
    for (const part of content) {
      if (
        part &&
        typeof part === "object" &&
        "text" in part &&
        typeof (part as { text: unknown }).text === "string"
      ) {
        raw += (part as { text: string }).text;
      }
    }
  }
  if (!raw) {
    return undefined;
  }
  const query = /<user_query>\s*([\s\S]*?)\s*<\/user_query>/i.exec(raw);
  const body = (query?.[1] ?? raw)
    .replace(/<timestamp>[\s\S]*?<\/timestamp>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return body.length > 0 ? body : undefined;
}

export function mapSessionsToSnaps(
  sessions: readonly TranscriptSession[],
  composers: readonly ComposerHeader[],
  metaById: ReadonlyMap<string, ComposerMeta>,
  selectedId: string | undefined,
  now: number = Date.now(),
  runningWindowMs: number = IDE_RUNNING_WINDOW_MS,
  limit: number = IDE_AGENT_LIMIT,
): AgentSnap[] {
  const byId = new Map(composers.map((c) => [c.composerId, c]));
  return sessions.slice(0, limit).map((session) => {
    const header = byId.get(session.id);
    const meta = metaById.get(session.id);
    const name =
      meta?.name?.trim() ||
      header?.name?.trim() ||
      meta?.subtitle?.trim() ||
      header?.subtitle?.trim() ||
      session.name ||
      session.id.slice(0, 8);
    const status = statusForSession(
      session,
      header,
      meta,
      selectedId,
      now,
      runningWindowMs,
    );
    return {
      id: session.id,
      name: name.slice(0, 36),
      status,
      updatedAt: Math.round(session.mtimeMs),
      cwd: session.projectSlug,
    };
  });
}

function statusForSession(
  session: TranscriptSession,
  header: ComposerHeader | undefined,
  meta: ComposerMeta | undefined,
  selectedId: string | undefined,
  now: number,
  runningWindowMs: number,
): AgentStatus {
  if (header?.hasBlockingPendingActions || header?.hasUnreadMessages) {
    return "waiting";
  }
  if (meta?.hasUnreadMessages) {
    return "waiting";
  }
  const dataStatus = meta?.status?.toLowerCase();
  if (
    dataStatus === "generating" ||
    dataStatus === "running" ||
    dataStatus === "streaming"
  ) {
    return "running";
  }
  if (selectedId && session.id === selectedId) {
    return "running";
  }
  if (now - session.mtimeMs <= runningWindowMs) {
    return "running";
  }
  return "done";
}

export function workspacesFromSessions(
  sessions: readonly TranscriptSession[],
  pathsBySlug: Map<string, string> = new Map(),
): WorkspaceOption[] {
  const seen = new Set<string>();
  const options: WorkspaceOption[] = [{ slug: "", label: "all" }];
  for (const session of sessions) {
    if (seen.has(session.projectSlug)) {
      continue;
    }
    seen.add(session.projectSlug);
    options.push({
      slug: session.projectSlug,
      label: labelForProjectSlug(session.projectSlug, pathsBySlug),
    });
  }
  return options;
}

/**
 * Live IDE agent mirror: agent-transcripts + selectedAgent (+ composer enrichment).
 */
export class IdeComposerMirror {
  private agents: AgentSnap[] = [];
  private workspaces: WorkspaceOption[] = [{ slug: "", label: "all" }];
  private workspaceSlug = "";
  private focusId: string | undefined;
  private ideSelectedId: string | undefined;
  private listOffset = 0;
  private onChange: (() => void) | undefined;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly scan: () => TranscriptSession[] = scanTranscriptSessions,
    private readonly loadHeaders: () => ComposerHeader[] = loadComposerHeaders,
    private readonly loadSelected: () => string | undefined = loadSelectedAgentId,
    private readonly pollMs: number = 2_500,
  ) {}

  setOnChange(handler: () => void): void {
    this.onChange = handler;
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
    const sessions = this.scan();
    const pathsBySlug = loadWorkspacePathsBySlug();
    this.workspaces = workspacesFromSessions(sessions, pathsBySlug);
    if (
      this.workspaceSlug &&
      !this.workspaces.some((w) => w.slug === this.workspaceSlug)
    ) {
      this.workspaceSlug = "";
    }
    const filtered = this.workspaceSlug
      ? sessions.filter((s) => s.projectSlug === this.workspaceSlug)
      : sessions;
    const selected = this.loadSelected();
    const headers = this.loadHeaders();
    const meta = loadComposerMetaById(filtered.map((s) => s.id));
    const next = mapSessionsToSnaps(filtered, headers, meta, selected);
    const prevFocus = this.focusId;
    this.agents = next;
    // Keep dial-selected focus stable while browsing; only default from IDE selection
    // when we have no focus yet.
    if (prevFocus && next.some((a) => a.id === prevFocus)) {
      this.focusId = prevFocus;
    } else if (selected && next.some((a) => a.id === selected)) {
      this.focusId = selected;
    } else {
      const waiting = next.find((a) => a.status === "waiting");
      const running = next.find((a) => a.status === "running");
      this.focusId = waiting?.id ?? running?.id ?? next[0]?.id;
    }
    this.ideSelectedId = selected;
    this.onChange?.();
  }

  snapshot(): {
    agents: AgentSnap[];
    focusId?: string;
    ideSelectedId?: string;
    counts: ReturnType<typeof countsFromAgents>;
    workspaceSlug: string;
    workspaceLabel: string;
  } {
    const current =
      this.workspaces.find((w) => w.slug === this.workspaceSlug) ??
      this.workspaces[0]!;
    return {
      agents: this.agents,
      counts: countsFromAgents(this.agents),
      workspaceSlug: current.slug,
      workspaceLabel: current.label,
      ...(this.focusId ? { focusId: this.focusId } : {}),
      ...(this.ideSelectedId ? { ideSelectedId: this.ideSelectedId } : {}),
    };
  }

  getFocusId(): string | undefined {
    return this.focusId;
  }

  cycleFocus(delta: number): void {
    if (this.agents.length === 0) {
      return;
    }
    const idx = Math.max(
      0,
      this.agents.findIndex((a) => a.id === this.focusId),
    );
    const next =
      (idx + delta + this.agents.length * 10) % this.agents.length;
    this.focusId = this.agents[next]?.id;
    this.onChange?.();
  }

  cycleWorkspace(delta: number): void {
    if (this.workspaces.length === 0) {
      return;
    }
    const idx = Math.max(
      0,
      this.workspaces.findIndex((w) => w.slug === this.workspaceSlug),
    );
    const next =
      (idx + delta + this.workspaces.length * 10) % this.workspaces.length;
    this.workspaceSlug = this.workspaces[next]?.slug ?? "";
    this.refresh();
  }

  scrollList(delta: number): void {
    this.listOffset = Math.max(0, this.listOffset + delta);
    this.onChange?.();
  }
}
