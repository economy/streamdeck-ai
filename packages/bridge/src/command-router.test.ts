import { describe, expect, it, vi } from "vitest";

import { CommandRouter } from "./command-router.js";
import type { AgentRegistry } from "./agent-registry.js";
import type { IdeComposerMirror } from "./ide-composers.js";
import type { IdeController } from "./ide-controller.js";
import type { IdeModelMirror } from "./ide-models.js";
import type { UsageService } from "./usage-service.js";

function fakeIde(): IdeController {
  return {
    approve: vi.fn(async () => undefined),
    skip: vi.fn(async () => undefined),
    allowlist: vi.fn(async () => undefined),
    pttStart: vi.fn(async () => undefined),
    pttEnd: vi.fn(async () => undefined),
    focusAgents: vi.fn(async () => undefined),
  } as unknown as IdeController;
}

function fakeIdeAgents(): IdeComposerMirror {
  return {
    refresh: vi.fn(),
    cycleFocus: vi.fn(),
    cycleWorkspace: vi.fn(),
    scrollList: vi.fn(),
  } as unknown as IdeComposerMirror;
}

function fakeAgents(): AgentRegistry {
  return {
    cancelFocused: vi.fn(async () => true),
    spawnFromClipboard: vi.fn(async () => undefined),
  } as unknown as AgentRegistry;
}

function fakeUsage(): UsageService {
  return {
    refresh: vi.fn(async () => undefined),
    cycleFocus: vi.fn(),
    toggleDetail: vi.fn(),
    linkFromCursorLocal: vi.fn(async () => true),
  } as unknown as UsageService;
}

function fakeModels(): IdeModelMirror {
  return {
    refresh: vi.fn(),
    cycle: vi.fn(),
    applyTargetId: vi.fn(() => "grok-4.6"),
    apply: vi.fn(() => true),
  } as unknown as IdeModelMirror;
}

function router() {
  const ide = fakeIde();
  const ideAgents = fakeIdeAgents();
  const agents = fakeAgents();
  const usage = fakeUsage();
  const models = fakeModels();
  const publish = vi.fn();
  const publishIdeAction = vi.fn();
  return {
    ide,
    ideAgents,
    agents,
    usage,
    models,
    publish,
    publishIdeAction,
    router: new CommandRouter(
      ide,
      ideAgents,
      agents,
      usage,
      models,
      publish,
      publishIdeAction,
    ),
  };
}

describe("CommandRouter", () => {
  it("routes approve to IdeController and publishes", async () => {
    const ctx = router();
    await ctx.router.handle({ type: "command", name: "approve" });
    expect(ctx.ide.approve).toHaveBeenCalledOnce();
    expect(ctx.publish).toHaveBeenCalledOnce();
  });

  it("routes cycleFocus to IDE composer mirror", async () => {
    const ctx = router();
    await ctx.router.handle({
      type: "command",
      name: "cycleFocus",
      delta: -1,
    });
    expect(ctx.ideAgents.cycleFocus).toHaveBeenCalledWith(-1);
  });

  it("refresh updates IDE composers, models, and usage", async () => {
    const ctx = router();
    await ctx.router.handle({ type: "command", name: "refresh" });
    expect(ctx.ideAgents.refresh).toHaveBeenCalledOnce();
    expect(ctx.models.refresh).toHaveBeenCalledOnce();
    expect(ctx.usage.refresh).toHaveBeenCalledOnce();
  });

  it("routes cycleUsageFocus to UsageService", async () => {
    const ctx = router();
    await ctx.router.handle({
      type: "command",
      name: "cycleUsageFocus",
      delta: 1,
    });
    expect(ctx.usage.cycleFocus).toHaveBeenCalledWith(1);
  });

  it("routes cycleModel to IdeModelMirror", async () => {
    const ctx = router();
    await ctx.router.handle({
      type: "command",
      name: "cycleModel",
      delta: 1,
    });
    expect(ctx.models.cycle).toHaveBeenCalledWith(1);
  });

  it("applyModel publishes switchModel ideAction", async () => {
    const ctx = router();
    await ctx.router.handle({ type: "command", name: "applyModel" });
    expect(ctx.models.apply).toHaveBeenCalledOnce();
    expect(ctx.publishIdeAction).toHaveBeenCalledWith({
      type: "ideAction",
      name: "switchModel",
      modelId: "grok-4.6",
    });
  });
});
