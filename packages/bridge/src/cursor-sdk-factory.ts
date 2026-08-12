import { Agent } from "@cursor/sdk";

import type {
  CursorAgentHandle,
  CursorRunHandle,
  CursorSdkFactory,
} from "./agent-registry.js";

type LiveAgent = Awaited<ReturnType<typeof Agent.create>>;

/**
 * Keeps live Agent instances so send/cancel work without resume round-trips.
 */
export class SessionCursorSdkFactory implements CursorSdkFactory {
  private readonly sessions = new Map<string, LiveAgent>();

  async create(options: {
    apiKey: string;
    model: { id: string };
    local: { cwd: string };
  }): Promise<CursorAgentHandle> {
    const agent = await Agent.create({
      apiKey: options.apiKey,
      model: options.model,
      local: { cwd: options.local.cwd },
    });
    this.sessions.set(agent.agentId, agent);
    return {
      agentId: agent.agentId,
      close: async () => {
        const session = this.sessions.get(agent.agentId);
        this.sessions.delete(agent.agentId);
        if (!session) {
          return;
        }
        session.close();
        if (typeof session[Symbol.asyncDispose] === "function") {
          await session[Symbol.asyncDispose]();
        }
      },
    };
  }

  async send(agent: CursorAgentHandle, prompt: string): Promise<CursorRunHandle> {
    const session = this.sessions.get(agent.agentId);
    if (!session) {
      throw new Error(`Unknown agent session: ${agent.agentId}`);
    }
    const run = await session.send(prompt);
    return {
      id: run.id,
      status: run.status,
      onDidChangeStatus: (listener) => run.onDidChangeStatus(listener),
      cancel: async () => {
        await run.cancel();
      },
      wait: async () => run.wait(),
      stream: () => run.stream(),
    };
  }
}
