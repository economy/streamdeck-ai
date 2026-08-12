import { describe, expect, it } from "vitest";

import {
  bridgeWsUrl,
  countsFromAgents,
  parseCommandMessage,
  parseStatusMessage,
} from "./protocol.js";

describe("protocol", () => {
  it("parses a command message", () => {
    const msg = parseCommandMessage({
      type: "command",
      name: "approve",
    });
    expect(msg.name).toBe("approve");
  });

  it("parses cycleFocus with delta", () => {
    const msg = parseCommandMessage({
      type: "command",
      name: "cycleFocus",
      delta: -1,
    });
    expect(msg.delta).toBe(-1);
  });

  it("rejects unknown commands", () => {
    expect(() =>
      parseCommandMessage({ type: "command", name: "explode" }),
    ).toThrow();
  });

  it("counts agent statuses", () => {
    const counts = countsFromAgents([
      {
        id: "a",
        name: "A",
        status: "running",
        updatedAt: 1,
      },
      {
        id: "b",
        name: "B",
        status: "done",
        updatedAt: 2,
      },
      {
        id: "c",
        name: "C",
        status: "waiting",
        updatedAt: 3,
      },
    ]);
    expect(counts).toEqual({
      waiting: 1,
      running: 1,
      done: 1,
      error: 0,
    });
  });

  it("builds the default bridge URL", () => {
    expect(bridgeWsUrl()).toBe("ws://127.0.0.1:3210/deck");
  });

  it("parses a status message", () => {
    const msg = parseStatusMessage({
      type: "status",
      agents: [],
      counts: { waiting: 0, running: 0, done: 0, error: 0 },
      usage: null,
      bridgeOnline: true,
    });
    expect(msg.type).toBe("status");
  });

  it("parses model dial fields", () => {
    const msg = parseStatusMessage({
      type: "status",
      agents: [],
      counts: { waiting: 0, running: 0, done: 0, error: 0 },
      usage: null,
      bridgeOnline: true,
      modelId: "grok-4.5",
      modelLabel: "Grok 4.5",
      modelPendingId: "default",
      modelPendingLabel: "Auto",
    });
    expect(msg.modelPendingLabel).toBe("Auto");
  });

  it("parses cycleModel", () => {
    expect(
      parseCommandMessage({ type: "command", name: "cycleModel", delta: 1 })
        .name,
    ).toBe("cycleModel");
  });
});
