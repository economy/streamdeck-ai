import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { AgentSnapSchema, type AgentSnap } from "@streamdeck-ai/shared";
import { z } from "zod";

import { configDir } from "./config.js";

const StoreSchema = z.object({
  agents: z.array(AgentSnapSchema),
  focusId: z.string().optional(),
});

export type AgentStoreData = z.infer<typeof StoreSchema>;

export interface AgentStorePort {
  load(): AgentStoreData;
  save(data: AgentStoreData): void;
}

export function agentStorePath(): string {
  return join(configDir(), "agents.json");
}

/**
 * Persists SDK agent snapshots so the deck survives bridge restarts.
 */
export class AgentStore implements AgentStorePort {
  constructor(private readonly path: string = agentStorePath()) {}

  load(): AgentStoreData {
    if (!existsSync(this.path)) {
      return { agents: [] };
    }
    try {
      const raw = JSON.parse(readFileSync(this.path, "utf8")) as unknown;
      return StoreSchema.parse(raw);
    } catch {
      return { agents: [] };
    }
  }

  save(data: AgentStoreData): void {
    mkdirSync(configDir(), { recursive: true });
    writeFileSync(this.path, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  }
}

/** In-memory store for unit tests — never touches the user config dir. */
export class MemoryAgentStore implements AgentStorePort {
  private data: AgentStoreData = { agents: [] };

  load(): AgentStoreData {
    return {
      agents: [...this.data.agents],
      focusId: this.data.focusId,
    };
  }

  save(data: AgentStoreData): void {
    this.data = {
      agents: [...data.agents],
      focusId: data.focusId,
    };
  }
}
