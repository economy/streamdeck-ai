import { beforeEach, describe, expect, it, vi } from "vitest";

const listRuns = vi.fn();
const cancelRun = vi.fn();

vi.mock("@cursor/sdk", () => ({
  Agent: {
    listRuns: (...args: unknown[]) => listRuns(...args),
    cancelRun: (...args: unknown[]) => cancelRun(...args),
  },
}));

import { cancelActiveRunForAgent } from "./run-canceller.js";

describe("cancelActiveRunForAgent", () => {
  beforeEach(() => {
    listRuns.mockReset();
    cancelRun.mockReset();
  });

  it("cancels the first active cloud run", async () => {
    listRuns.mockResolvedValueOnce({
      items: [{ id: "run-1", status: "running" }],
    });
    cancelRun.mockResolvedValueOnce(undefined);

    await expect(
      cancelActiveRunForAgent({
        agentId: "agent-1",
        apiKey: "key",
        cwd: "/tmp",
      }),
    ).resolves.toBe(true);

    expect(cancelRun).toHaveBeenCalledWith("run-1", {
      runtime: "cloud",
      agentId: "agent-1",
      apiKey: "key",
    });
  });

  it("falls back to local when cloud has no active run", async () => {
    listRuns
      .mockResolvedValueOnce({ items: [{ id: "old", status: "finished" }] })
      .mockResolvedValueOnce({ items: [{ id: "local-run", status: "running" }] });
    cancelRun.mockResolvedValueOnce(undefined);

    await expect(
      cancelActiveRunForAgent({
        agentId: "agent-1",
        apiKey: "key",
        cwd: "/repo",
      }),
    ).resolves.toBe(true);

    expect(cancelRun).toHaveBeenCalledWith("local-run", {
      runtime: "local",
      cwd: "/repo",
    });
  });

  it("returns false when nothing is active", async () => {
    listRuns.mockResolvedValue({ items: [] });
    await expect(
      cancelActiveRunForAgent({
        agentId: "agent-1",
        apiKey: "key",
        cwd: "/tmp",
      }),
    ).resolves.toBe(false);
    expect(cancelRun).not.toHaveBeenCalled();
  });
});
