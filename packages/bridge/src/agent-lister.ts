import { Agent } from "@cursor/sdk";

export type ListedAgent = {
  id: string;
  name?: string;
  status?: string;
};

/**
 * Lists Cursor SDK agents for deck status sync.
 */
export async function listCursorAgents(opts: {
  runtime: "cloud" | "local";
  cwd?: string;
  apiKey: string;
  limit: number;
}): Promise<ListedAgent[]> {
  if (opts.runtime === "cloud") {
    const result = await Agent.list({
      apiKey: opts.apiKey,
      runtime: "cloud",
      limit: opts.limit,
    });
    return result.items.map((item) => {
      const listed: ListedAgent = { id: item.agentId, name: item.name };
      if (item.status !== undefined) {
        listed.status = item.status;
      }
      return listed;
    });
  }

  // Local list options don't take apiKey on the options object in current SDK typings;
  // auth still comes from env / prior Cursor.configure if needed.
  process.env.CURSOR_API_KEY ??= opts.apiKey;
  const result = await Agent.list({
    runtime: "local",
    cwd: opts.cwd ?? process.cwd(),
    limit: opts.limit,
  });
  return result.items.map((item) => {
    const listed: ListedAgent = { id: item.agentId, name: item.name };
    if (item.status !== undefined) {
      listed.status = item.status;
    }
    return listed;
  });
}
