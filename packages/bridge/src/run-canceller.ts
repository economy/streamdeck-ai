import { Agent } from "@cursor/sdk";

export type CancelRunOptions = {
  agentId: string;
  apiKey: string;
  cwd: string;
};

/**
 * Cancels the newest active SDK run for an agent (cloud then local).
 * Used when the bridge did not own the in-memory Run handle (discovered agents).
 */
export async function cancelActiveRunForAgent(
  opts: CancelRunOptions,
): Promise<boolean> {
  const cloud = await tryCancel(opts.agentId, {
    runtime: "cloud",
    apiKey: opts.apiKey,
    limit: 5,
  });
  if (cloud) {
    return true;
  }
  return tryCancel(opts.agentId, {
    runtime: "local",
    cwd: opts.cwd,
    limit: 5,
  });
}

async function tryCancel(
  agentId: string,
  listOpts:
    | { runtime: "cloud"; apiKey: string; limit: number }
    | { runtime: "local"; cwd: string; limit: number },
): Promise<boolean> {
  try {
    const { items } = await Agent.listRuns(agentId, listOpts);
    const active = items.find((run) => {
      const status = String(run.status).toLowerCase();
      return (
        status === "running" ||
        status === "creating" ||
        status === "pending" ||
        status === "waiting"
      );
    });
    if (!active) {
      return false;
    }
    if (listOpts.runtime === "cloud") {
      await Agent.cancelRun(active.id, {
        runtime: "cloud",
        agentId,
        apiKey: listOpts.apiKey,
      });
    } else {
      await Agent.cancelRun(active.id, {
        runtime: "local",
        cwd: listOpts.cwd,
      });
    }
    return true;
  } catch (err) {
    console.error(
      `[streamdeck-ai] cancelRun (${listOpts.runtime}) failed:`,
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}
