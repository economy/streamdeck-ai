import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { DEFAULT_BRIDGE_PORT } from "@streamdeck-ai/shared";
import { z } from "zod";

import { readCursorSessionToken } from "./cursor-local-session.js";

const ShortcutSchema = z.object({
  key: z.string(),
  modifiers: z.array(z.enum(["command", "control", "option", "shift"])).default([]),
});

export const BridgeConfigSchema = z.object({
  port: z.number().int().positive().default(DEFAULT_BRIDGE_PORT),
  cursorApiKey: z.string().optional(),
  cursorSessionToken: z.string().optional(),
  cursorAdminApiKey: z.string().optional(),
  defaultCwd: z.string().optional(),
  /** Optional. If omitted, the bridge resolves a model from `Cursor.models.list()`. */
  modelId: z.string().min(1).optional(),
  /**
   * Allowlist for the Model dial (ids from Cursor `availableDefaultModels2`).
   * Intersected with the live catalog when present.
   */
  modelCycle: z
    .array(z.string().min(1))
    .default([
      "grok-4.6",
      "grok-4.5",
      "composer-2.5",
      "claude-opus-5",
      "gpt-5.6-sol",
    ]),
  cursorAppName: z.string().default("Cursor"),
  shortcuts: z
    .object({
      approve: ShortcutSchema.default({ key: "return", modifiers: [] }),
      skip: ShortcutSchema.default({ key: "escape", modifiers: [] }),
      allowlist: ShortcutSchema.default({
        key: "return",
        modifiers: ["shift"],
      }),
      ptt: ShortcutSchema.default({ key: "m", modifiers: ["control"] }),
      focusAgents: ShortcutSchema.default({
        key: "a",
        modifiers: ["command", "shift"],
      }),
    })
    .default({}),
  usagePollMs: z.number().int().positive().default(60_000),
});

export type BridgeConfig = z.infer<typeof BridgeConfigSchema>;
export type Shortcut = z.infer<typeof ShortcutSchema>;

export function configDir(): string {
  return join(homedir(), ".config", "streamdeck-ai");
}

export function configPath(): string {
  return join(configDir(), "config.json");
}

function envOverrides(): Partial<BridgeConfig> {
  const overrides: Partial<BridgeConfig> = {};
  if (process.env.STREAMDECK_AI_PORT) {
    overrides.port = Number(process.env.STREAMDECK_AI_PORT);
  }
  if (process.env.CURSOR_API_KEY) {
    overrides.cursorApiKey = process.env.CURSOR_API_KEY;
  }
  if (process.env.CURSOR_SESSION_TOKEN) {
    overrides.cursorSessionToken = process.env.CURSOR_SESSION_TOKEN;
  }
  if (process.env.STREAMDECK_AI_DEFAULT_CWD) {
    overrides.defaultCwd = process.env.STREAMDECK_AI_DEFAULT_CWD;
  }
  return overrides;
}

export function loadConfig(): BridgeConfig {
  const path = configPath();
  let fileData: unknown = {};
  if (existsSync(path)) {
    fileData = JSON.parse(readFileSync(path, "utf8")) as unknown;
  } else {
    ensureDefaultConfig();
  }
  return BridgeConfigSchema.parse({
    ...(typeof fileData === "object" && fileData !== null ? fileData : {}),
    ...envOverrides(),
  });
}

export function ensureDefaultConfig(): void {
  const dir = configDir();
  mkdirSync(dir, { recursive: true });
  const path = configPath();
  if (!existsSync(path)) {
    const starter = BridgeConfigSchema.parse({});
    writeFileSync(path, `${JSON.stringify(starter, null, 2)}\n`, "utf8");
  }
}

/**
 * Merges a patch into the on-disk config file without dropping unknown keys.
 */
export function updateConfigFile(patch: Record<string, unknown>): void {
  ensureDefaultConfig();
  const path = configPath();
  let existing: Record<string, unknown> = {};
  if (existsSync(path)) {
    const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      existing = raw as Record<string, unknown>;
    }
  }
  writeFileSync(
    path,
    `${JSON.stringify({ ...existing, ...patch }, null, 2)}\n`,
    "utf8",
  );
}

/**
 * Fresh session token for usage API.
 * Order: env → Cursor IDE local login (`state.vscdb`) → config cache.
 * Local login wins over a stale pasted cookie in config.
 */
export function resolveSessionToken(): string | undefined {
  const fromEnv = process.env.CURSOR_SESSION_TOKEN?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  const fromCursor = readCursorSessionToken();
  if (fromCursor) {
    return fromCursor;
  }
  return loadConfig().cursorSessionToken?.trim();
}
