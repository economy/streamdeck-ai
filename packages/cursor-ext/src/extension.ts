import * as vscode from "vscode";
import WebSocket from "ws";

const BRIDGE_URL = "ws://127.0.0.1:3210/deck";
const RECONNECT_MS = 1_500;
const DEBOUNCE_MS = 180;

const OPEN_COMMANDS = [
  "canvas.openAgentByConversationId",
  "glass.openAgentById",
  "composer.openComposer",
] as const;

/** Cursor built-ins — never inject keystrokes / type into the chat input. */
const SWITCH_MODEL_COMMANDS = [
  "cursorai.action.switchToModelSlug",
  "cursorai.action.switchToModelSlugInGlass",
  "glass.cursorai.action.switchToModelSlugInGlass",
] as const;

const OPEN_MODEL_PICKER_COMMANDS = [
  "glass.openModelPicker",
  "openModelPicker",
  "composer.openModelToggle",
] as const;

type StatusPayload = {
  type?: string;
  focusId?: string;
};

type IdeActionPayload = {
  type?: string;
  name?: string;
  modelId?: string;
};

let socket: WebSocket | undefined;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let debounceTimer: ReturnType<typeof setTimeout> | undefined;
let lastFocusId: string | undefined;
let output: vscode.OutputChannel | undefined;

/**
 * Sync Cursor's open agent / model to the Stream Deck via the local bridge.
 */
export function activate(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel("Stream Deck AI Focus");
  context.subscriptions.push(output);

  context.subscriptions.push(
    vscode.commands.registerCommand("streamdeckAi.focusDialAgent", async () => {
      if (!lastFocusId) {
        void vscode.window.showInformationMessage(
          "Stream Deck AI: no dial focus yet (is the bridge running?)",
        );
        return;
      }
      await focusAgent(lastFocusId);
    }),
  );

  connect();
  context.subscriptions.push({
    dispose: () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      socket?.close();
      socket = undefined;
    },
  });
  log("activated; connecting to bridge");
}

export function deactivate(): void {
  socket?.close();
  socket = undefined;
}

function connect(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  try {
    socket?.close();
  } catch {
    // ignore
  }

  const ws = new WebSocket(BRIDGE_URL);
  socket = ws;

  ws.on("open", () => log("bridge connected"));
  ws.on("message", (data) => {
    try {
      const raw = typeof data === "string" ? data : data.toString();
      const msg = JSON.parse(raw) as StatusPayload & IdeActionPayload;
      if (msg.type === "ideAction") {
        void handleIdeAction(msg);
        return;
      }
      if (msg.type !== "status" || !msg.focusId) {
        return;
      }
      if (msg.focusId === lastFocusId) {
        return;
      }
      lastFocusId = msg.focusId;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        void focusAgent(msg.focusId!);
      }, DEBOUNCE_MS);
    } catch (err) {
      log(`bad payload: ${String(err)}`);
    }
  });
  ws.on("close", () => {
    log("bridge disconnected; retrying");
    scheduleReconnect();
  });
  ws.on("error", (err) => {
    log(`bridge error: ${err.message}`);
    try {
      ws.close();
    } catch {
      // ignore
    }
  });
}

function scheduleReconnect(): void {
  if (reconnectTimer) {
    return;
  }
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    connect();
  }, RECONNECT_MS);
}

async function handleIdeAction(msg: IdeActionPayload): Promise<void> {
  if (msg.name === "switchModel" && msg.modelId) {
    const ok = await switchModel(msg.modelId);
    if (!ok) {
      log(`switchModel failed for ${msg.modelId}; opening picker`);
      await openModelPicker();
    }
    return;
  }
  if (msg.name === "openModelPicker") {
    await openModelPicker();
  }
}

async function switchModel(modelId: string): Promise<boolean> {
  const arg = {
    modelIdWithParams: JSON.stringify({ modelId, params: [] }),
    modelSlug: modelId,
  };
  for (const command of SWITCH_MODEL_COMMANDS) {
    try {
      await vscode.commands.executeCommand(command, arg);
      log(`switched model → ${modelId} via ${command}`);
      return true;
    } catch (err) {
      log(`${command} failed: ${String(err)}`);
    }
  }
  return false;
}

async function openModelPicker(): Promise<void> {
  for (const command of OPEN_MODEL_PICKER_COMMANDS) {
    try {
      await vscode.commands.executeCommand(command);
      log(`opened model picker via ${command}`);
      return;
    } catch (err) {
      log(`${command} failed: ${String(err)}`);
    }
  }
  log("could not open model picker via built-in commands");
}

async function focusAgent(agentId: string): Promise<void> {
  for (const command of OPEN_COMMANDS) {
    try {
      await vscode.commands.executeCommand(command, agentId);
      log(`focused ${agentId.slice(0, 8)} via ${command}`);
      return;
    } catch (err) {
      log(`${command} failed: ${String(err)}`);
    }
  }
  log(`could not focus agent ${agentId.slice(0, 8)}`);
}

function log(message: string): void {
  output?.appendLine(`[${new Date().toISOString()}] ${message}`);
}
