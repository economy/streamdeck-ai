import { z } from "zod";

/** Agent lifecycle states shown on the Stream Deck. */
export const AgentStatusSchema = z.enum([
  "waiting",
  "running",
  "done",
  "error",
]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const AgentSnapSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: AgentStatusSchema,
  cwd: z.string().optional(),
  updatedAt: z.number().int().nonnegative(),
});
export type AgentSnap = z.infer<typeof AgentSnapSchema>;

export const StatusCountsSchema = z.object({
  waiting: z.number().int().nonnegative(),
  running: z.number().int().nonnegative(),
  done: z.number().int().nonnegative(),
  error: z.number().int().nonnegative(),
});
export type StatusCounts = z.infer<typeof StatusCountsSchema>;

export const UsageFocusSchema = z.enum(["auto", "api", "total"]);
export type UsageFocus = z.infer<typeof UsageFocusSchema>;

export const UsageSnapSchema = z.object({
  used: z.number().nonnegative(),
  limit: z.number().nonnegative().nullable(),
  label: z.string(),
  /** Percent for the usage bar — follows {@link UsageSnap.focus}. */
  percent: z.number().min(0).max(100).nullable(),
  /** Cursor Auto / included-total bucket (`autoPercentUsed`). */
  autoPercent: z.number().min(0).max(100).nullable().optional(),
  /** Named / API / “premium” bucket (`apiPercentUsed`). */
  apiPercent: z.number().min(0).max(100).nullable().optional(),
  /** Blended total (`totalPercentUsed`). */
  totalPercent: z.number().min(0).max(100).nullable().optional(),
  /** Which bucket drives `percent` / dial emphasis. */
  focus: UsageFocusSchema.optional(),
});
export type UsageSnap = z.infer<typeof UsageSnapSchema>;

export const UsageStateSchema = z.enum([
  "ready",
  "missing_token",
  "fetch_failed",
]);
export type UsageState = z.infer<typeof UsageStateSchema>;

export const StatusMessageSchema = z.object({
  type: z.literal("status"),
  agents: z.array(AgentSnapSchema),
  focusId: z.string().optional(),
  counts: StatusCountsSchema,
  usage: UsageSnapSchema.nullable().optional(),
  usageState: UsageStateSchema.optional(),
  workspaceLabel: z.string().optional(),
  workspaceSlug: z.string().optional(),
  /** Composer id currently selected in the Cursor Agents UI. */
  ideSelectedId: z.string().optional(),
  /** Live model id for the focused (or global default) chat. */
  modelId: z.string().optional(),
  /** Human label for {@link StatusMessage.modelId}. */
  modelLabel: z.string().optional(),
  /** Dial-selected model waiting for picker apply. */
  modelPendingId: z.string().optional(),
  modelPendingLabel: z.string().optional(),
  bridgeOnline: z.boolean().default(true),
});
export type StatusMessage = z.infer<typeof StatusMessageSchema>;

export const CommandNameSchema = z.enum([
  "approve",
  "skip",
  "allowlist",
  "pttStart",
  "pttEnd",
  "focusAgents",
  "cancel",
  "spawnFromClipboard",
  "refresh",
  "cycleFocus",
  "scrollList",
  "toggleUsageDetail",
  "cycleUsageFocus",
  "cycleModel",
  "applyModel",
  "linkUsage",
  "cycleWorkspace",
]);
export type CommandName = z.infer<typeof CommandNameSchema>;

export const CommandMessageSchema = z.object({
  type: z.literal("command"),
  name: CommandNameSchema,
  delta: z.number().int().optional(),
});
export type CommandMessage = z.infer<typeof CommandMessageSchema>;

/**
 * Bridge → Cursor extension actions (executed via vscode.commands, not keystrokes).
 */
export const IdeActionMessageSchema = z.object({
  type: z.literal("ideAction"),
  name: z.enum(["switchModel", "openModelPicker"]),
  modelId: z.string().min(1).optional(),
});
export type IdeActionMessage = z.infer<typeof IdeActionMessageSchema>;

export const DEFAULT_BRIDGE_PORT = 3210;
export const DEFAULT_BRIDGE_HOST = "127.0.0.1";

export function bridgeWsUrl(
  port: number = DEFAULT_BRIDGE_PORT,
  host: string = DEFAULT_BRIDGE_HOST,
): string {
  return `ws://${host}:${port}/deck`;
}

export function emptyCounts(): StatusCounts {
  return { waiting: 0, running: 0, done: 0, error: 0 };
}

export function countsFromAgents(agents: readonly AgentSnap[]): StatusCounts {
  const counts = emptyCounts();
  for (const agent of agents) {
    counts[agent.status] += 1;
  }
  return counts;
}

export function parseCommandMessage(raw: unknown): CommandMessage {
  return CommandMessageSchema.parse(raw);
}

export function parseStatusMessage(raw: unknown): StatusMessage {
  return StatusMessageSchema.parse(raw);
}

export function parseIdeActionMessage(raw: unknown): IdeActionMessage {
  return IdeActionMessageSchema.parse(raw);
}
