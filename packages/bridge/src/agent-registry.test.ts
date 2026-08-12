import { describe, expect, it, vi } from "vitest";

import {
  AgentRegistry,
  type CursorAgentHandle,
  type CursorRunHandle,
  type CursorSdkFactory,
} from "./agent-registry.js";
import { MemoryAgentStore } from "./agent-store.js";
import type { BridgeConfig } from "./config.js";
import { BridgeConfigSchema } from "./config.js";

function registry(
  factory: CursorSdkFactory,
  clipboard: { readText: () => Promise<string> },
  modelCatalog?: { list: () => Promise<Array<{ id: string }>> },
): AgentRegistry {
  return new AgentRegistry(
    config(),
    factory,
    clipboard,
    modelCatalog,
    new MemoryAgentStore(),
  );
}

function config(partial: Partial<BridgeConfig> = {}): BridgeConfig {
  return BridgeConfigSchema.parse({
    cursorApiKey: "test-key",
    defaultCwd: "/tmp",
    ...partial,
  });
}

function createFakeSdk(runStatus = "running"): {
  factory: CursorSdkFactory;
  run: CursorRunHandle;
  finish: () => void;
} {
  const listeners = new Set<(status: string) => void>();
  let releaseStream: (() => void) | undefined;
  const streamGate = new Promise<void>((resolve) => {
    releaseStream = resolve;
  });
  const run: CursorRunHandle = {
    id: "run-1",
    status: runStatus,
    onDidChangeStatus: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    cancel: vi.fn(async () => {
      run.status = "cancelled";
      for (const l of listeners) l("cancelled");
      releaseStream?.();
    }),
    wait: vi.fn(async () => {
      await streamGate;
      return { status: run.status === "cancelled" ? "cancelled" : "finished" };
    }),
    stream: async function* () {
      await streamGate;
    },
  };

  const factory: CursorSdkFactory = {
    create: vi.fn(async () => {
      const handle: CursorAgentHandle = {
        agentId: "agent-1",
        close: vi.fn(),
      };
      return handle;
    }),
    send: vi.fn(async () => run),
  };

  return {
    factory,
    run,
    finish: () => {
      releaseStream?.();
    },
  };
}

describe("AgentRegistry", () => {
  it("spawns from clipboard and tracks running status", async () => {
    const { factory } = createFakeSdk("running");
    const clipboard = {
      readText: vi.fn(async () => "Fix the flaky test"),
    };
    const reg = registry(factory, clipboard, {
      list: async () => [{ id: "auto" }],
    });

    const id = await reg.spawnFromClipboard();
    const snap = reg.snapshot();

    expect(id).toBeTruthy();
    expect(snap.counts.running).toBe(1);
    expect(snap.focusId).toBe(id);
    expect(snap.agents[0]?.name).toContain("Fix the flaky");
  });

  it("cycles focus across agents", () => {
    const { factory } = createFakeSdk();
    const reg = registry(factory, { readText: async () => "" });
    reg.upsertForTest({
      id: "a",
      name: "A",
      status: "running",
      updatedAt: 2,
    });
    reg.upsertForTest({
      id: "b",
      name: "B",
      status: "done",
      updatedAt: 1,
    });

    reg.cycleFocus(1);
    const first = reg.getFocusId();
    reg.cycleFocus(1);
    const second = reg.getFocusId();
    expect(first).not.toBe(second);
  });

  it("cancelFocused cancels the active run", async () => {
    const { factory, run } = createFakeSdk("running");
    const reg = registry(
      factory,
      { readText: async () => "cancel-me prompt" },
      { list: async () => [{ id: "auto" }] },
    );
    await reg.spawnFromClipboard();
    await expect(reg.cancelFocused()).resolves.toBe(true);
    expect(run.cancel).toHaveBeenCalledOnce();
    expect(reg.snapshot().counts.error).toBe(1);
  });

  it("cancelFocused returns false when there is no live run and no API key", async () => {
    const { factory } = createFakeSdk();
    const reg = new AgentRegistry(
      BridgeConfigSchema.parse({ defaultCwd: "/tmp" }),
      factory,
      { readText: async () => "" },
      undefined,
      new MemoryAgentStore(),
    );
    reg.upsertForTest({
      id: "stale",
      name: "stale",
      status: "running",
      updatedAt: 1,
    });
    await expect(reg.cancelFocused()).resolves.toBe(false);
  });
});
