import { randomUUID } from "node:crypto";

import type { AgentSnap, AgentStatus } from "@streamdeck-ai/shared";
import { countsFromAgents } from "@streamdeck-ai/shared";

import type { ClipboardReader } from "./clipboard.js";
import type { BridgeConfig } from "./config.js";
import { type AgentStorePort, AgentStore } from "./agent-store.js";
import {
  type ModelCatalog,
  resolveModelId,
} from "./model-resolver.js";
import { cancelActiveRunForAgent } from "./run-canceller.js";

/** Narrow SDK surface so tests can inject fakes. */
export interface CursorAgentHandle {
  agentId: string;
  close(): Promise<void> | void;
}

export interface CursorRunHandle {
  id: string;
  status: string;
  onDidChangeStatus(listener: (status: string) => void): () => void;
  cancel(): Promise<void>;
  wait(): Promise<{ status: string }>;
  stream(): AsyncIterable<unknown>;
}

export interface CursorSdkFactory {
  create(options: {
    apiKey: string;
    model: { id: string };
    local: { cwd: string };
  }): Promise<CursorAgentHandle>;
  send(agent: CursorAgentHandle, prompt: string): Promise<CursorRunHandle>;
}

type InternalAgent = {
  snap: AgentSnap;
  agent: CursorAgentHandle;
  run?: CursorRunHandle;
  stopStatusListener?: () => void;
};

/**
 * Owns Cursor SDK agents and exposes deck-friendly status snapshots.
 */
export class AgentRegistry {
  private readonly agents = new Map<string, InternalAgent>();
  private focusId: string | undefined;
  private listOffset = 0;
  private onChange: (() => void) | undefined;

  constructor(
    private readonly config: BridgeConfig,
    private readonly sdk: CursorSdkFactory,
    private readonly clipboard: ClipboardReader,
    private readonly modelCatalog?: ModelCatalog,
    private readonly store: AgentStorePort = new AgentStore(),
  ) {}

  setOnChange(handler: () => void): void {
    this.onChange = handler;
  }

  /** Restore persisted snaps after bridge restart (display-only until resumed). */
  hydrateFromDisk(): void {
    const data = this.store.load();
    for (const snap of data.agents) {
      if (this.agents.has(snap.id)) {
        continue;
      }
      this.agents.set(snap.id, {
        snap,
        agent: { agentId: snap.id, close: () => undefined },
      });
    }
    if (data.focusId && this.agents.has(data.focusId)) {
      this.focusId = data.focusId;
    } else {
      this.focusId = this.list()[0]?.id;
    }
    this.emit();
  }

  /**
   * Merge agents discovered via `Agent.list` (cloud + local cwd).
   * Keeps the deck populated after restarts even if in-memory runs are gone.
   */
  async syncDiscoveredAgents(
    listFn: (opts: {
      runtime: "cloud" | "local";
      cwd?: string;
      apiKey: string;
      limit: number;
    }) => Promise<Array<{ id: string; name?: string; status?: string }>>,
  ): Promise<void> {
    const apiKey = this.config.cursorApiKey ?? process.env.CURSOR_API_KEY;
    if (!apiKey) {
      return;
    }
    const cwd = this.config.defaultCwd ?? process.cwd();
    const discovered: Array<{ id: string; name?: string; status?: string }> =
      [];
    try {
      discovered.push(
        ...(await listFn({ runtime: "cloud", apiKey, limit: 20 })),
      );
    } catch (err) {
      console.error("[streamdeck-ai] cloud Agent.list failed:", err);
    }
    try {
      discovered.push(
        ...(await listFn({ runtime: "local", cwd, apiKey, limit: 20 })),
      );
    } catch (err) {
      console.error("[streamdeck-ai] local Agent.list failed:", err);
    }

    for (const item of discovered) {
      const status = mapSdkStatus(String(item.status ?? "running"));
      const existing = this.agents.get(item.id);
      if (existing) {
        existing.snap = {
          ...existing.snap,
          name: item.name?.slice(0, 28) || existing.snap.name,
          status,
          updatedAt: Date.now(),
        };
        continue;
      }
      this.agents.set(item.id, {
        snap: {
          id: item.id,
          name: (item.name ?? item.id).slice(0, 28),
          status,
          cwd,
          updatedAt: Date.now(),
        },
        agent: { agentId: item.id, close: () => undefined },
      });
    }
    this.focusId ??= this.list()[0]?.id;
    this.emit();
  }

  list(): AgentSnap[] {
    return [...this.agents.values()]
      .map((a) => a.snap)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getFocusId(): string | undefined {
    return this.focusId;
  }

  getListOffset(): number {
    return this.listOffset;
  }

  snapshot(): {
    agents: AgentSnap[];
    focusId?: string;
    counts: ReturnType<typeof countsFromAgents>;
  } {
    const agents = this.list();
    return {
      agents,
      ...(this.focusId ? { focusId: this.focusId } : {}),
      counts: countsFromAgents(agents),
    };
  }

  cycleFocus(delta: number): void {
    const agents = this.list();
    if (agents.length === 0) {
      this.focusId = undefined;
      this.emit();
      return;
    }
    const currentIndex = Math.max(
      0,
      agents.findIndex((a) => a.id === this.focusId),
    );
    const next =
      (currentIndex + delta + agents.length * 10) % agents.length;
    this.focusId = agents[next]?.id;
    this.emit();
  }

  scrollList(delta: number): void {
    this.listOffset = Math.max(0, this.listOffset + delta);
    this.emit();
  }

  async spawnFromClipboard(): Promise<string> {
    const prompt = await this.clipboard.readText();
    if (!prompt) {
      throw new Error("Clipboard is empty — copy a prompt before spawning");
    }
    return this.spawn(prompt);
  }

  async spawn(prompt: string, cwd?: string): Promise<string> {
    const apiKey = this.config.cursorApiKey ?? process.env.CURSOR_API_KEY;
    if (!apiKey) {
      throw new Error(
        "Missing cursorApiKey in config or CURSOR_API_KEY env var",
      );
    }
    const workdir = cwd ?? this.config.defaultCwd ?? process.cwd();
    const id = randomUUID();
    const name = prompt.slice(0, 28).replace(/\s+/g, " ") || "agent";
    const modelId = await resolveModelId(
      apiKey,
      this.config.modelId,
      this.modelCatalog,
    );

    const agent = await this.sdk.create({
      apiKey,
      model: { id: modelId },
      local: { cwd: workdir },
    });

    const entry: InternalAgent = {
      snap: {
        id,
        name,
        status: "running",
        cwd: workdir,
        updatedAt: Date.now(),
      },
      agent,
    };
    this.agents.set(id, entry);
    this.focusId = id;
    this.emit();

    try {
      const run = await this.sdk.send(agent, prompt);
      entry.run = run;
      entry.stopStatusListener = run.onDidChangeStatus((status) => {
        this.updateStatus(id, mapSdkStatus(status));
      });
      this.updateStatus(id, mapSdkStatus(run.status));
      void this.consumeRun(id, run);
    } catch (err) {
      this.updateStatus(id, "error");
      throw err;
    }

    return id;
  }

  /**
   * Cancels the focused SDK agent's active run.
   * Prefers the in-memory handle; otherwise uses Agent.listRuns + cancelRun
   * so discovered cloud/local agents work without Spawn-from-deck.
   * @returns false when nothing cancellable (done agents / IDE-only chats).
   */
  async cancelFocused(): Promise<boolean> {
    if (!this.focusId) {
      return false;
    }
    const entry = this.agents.get(this.focusId);
    if (!entry) {
      return false;
    }

    if (entry.run) {
      await entry.run.cancel();
      this.updateStatus(entry.snap.id, "error");
      return true;
    }

    const apiKey = this.config.cursorApiKey ?? process.env.CURSOR_API_KEY;
    if (!apiKey) {
      return false;
    }
    const cancelled = await cancelActiveRunForAgent({
      agentId: entry.snap.id,
      apiKey,
      cwd: entry.snap.cwd ?? this.config.defaultCwd ?? process.cwd(),
    });
    if (cancelled) {
      this.updateStatus(entry.snap.id, "error");
    }
    return cancelled;
  }

  async disposeAll(): Promise<void> {
    for (const entry of this.agents.values()) {
      entry.stopStatusListener?.();
      try {
        await entry.run?.cancel();
      } catch {
        // ignore
      }
      try {
        await entry.agent.close();
      } catch {
        // ignore
      }
    }
    this.agents.clear();
    this.focusId = undefined;
  }

  /** Test helper to inject a synthetic agent snap. */
  upsertForTest(snap: AgentSnap): void {
    const stubAgent: CursorAgentHandle = {
      agentId: snap.id,
      close: () => undefined,
    };
    this.agents.set(snap.id, { snap, agent: stubAgent });
    this.focusId ??= snap.id;
    this.emit();
  }

  private async consumeRun(id: string, run: CursorRunHandle): Promise<void> {
    try {
      for await (const _event of run.stream()) {
        // Drain stream so the run progresses; status listener updates UI.
      }
      const result = await run.wait();
      this.updateStatus(id, mapSdkStatus(result.status));
    } catch {
      this.updateStatus(id, "error");
    }
  }

  private updateStatus(id: string, status: AgentStatus): void {
    const entry = this.agents.get(id);
    if (!entry) {
      return;
    }
    entry.snap = {
      ...entry.snap,
      status,
      updatedAt: Date.now(),
    };
    this.emit();
  }

  private emit(): void {
    this.persist();
    this.onChange?.();
  }

  private persist(): void {
    try {
      this.store.save({
        agents: this.list(),
        ...(this.focusId ? { focusId: this.focusId } : {}),
      });
    } catch (err) {
      console.error("[streamdeck-ai] failed to persist agents:", err);
    }
  }
}

export function mapSdkStatus(status: string): AgentStatus {
  switch (status) {
    case "running":
      return "running";
    case "waiting":
    case "idle":
    case "awaiting_input":
      return "waiting";
    case "finished":
    case "done":
    case "completed":
      return "done";
    case "error":
    case "cancelled":
    case "canceled":
      return "error";
    default:
      return "running";
  }
}
