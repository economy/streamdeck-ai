import {
  type CommandMessage,
  type StatusMessage,
  bridgeWsUrl,
  emptyCounts,
  parseStatusMessage,
} from "@streamdeck-ai/shared";
import WebSocket from "ws";

export type StatusListener = (status: StatusMessage) => void;

/**
 * Reconnecting WebSocket client for the local streamdeck-ai bridge.
 * Uses the `ws` package (Stream Deck plugins run Node 20, which has no global WebSocket).
 */
export class BridgeClient {
  private socket: WebSocket | undefined;
  private readonly listeners = new Set<StatusListener>();
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private lastStatus: StatusMessage = {
    type: "status",
    agents: [],
    counts: emptyCounts(),
    usage: null,
    bridgeOnline: false,
  };

  constructor(
    private readonly port: number = Number(
      process.env.STREAMDECK_AI_PORT ?? 3210,
    ),
  ) {}

  getStatus(): StatusMessage {
    return this.lastStatus;
  }

  onStatus(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.lastStatus);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    this.socket?.close();
    this.socket = undefined;
  }

  send(command: CommandMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    this.socket.send(JSON.stringify(command));
  }

  isConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  private connect(): void {
    if (this.stopped) {
      return;
    }
    const url = bridgeWsUrl(this.port);
    const socket = new WebSocket(url);
    this.socket = socket;

    socket.on("open", () => {
      this.setOnline(true);
    });

    socket.on("message", (data) => {
      try {
        const raw = typeof data === "string" ? data : data.toString();
        const status = parseStatusMessage(JSON.parse(raw));
        this.lastStatus = { ...status, bridgeOnline: true };
        this.emit();
      } catch {
        // ignore malformed payloads
      }
    });

    socket.on("close", () => {
      this.setOnline(false);
      this.scheduleReconnect();
    });

    socket.on("error", () => {
      socket.close();
    });
  }

  private setOnline(online: boolean): void {
    this.lastStatus = { ...this.lastStatus, bridgeOnline: online };
    this.emit();
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) {
      return;
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, 1500);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.lastStatus);
    }
  }
}

export const bridgeClient = new BridgeClient();
