import { createServer, type Server as HttpServer } from "node:http";

import {
  type CommandMessage,
  type IdeActionMessage,
  type StatusMessage,
  emptyCounts,
  parseCommandMessage,
} from "@streamdeck-ai/shared";
import { WebSocketServer, type WebSocket } from "ws";

export type CommandHandler = (command: CommandMessage) => Promise<void> | void;

/**
 * Localhost WebSocket gateway between the Stream Deck plugin and bridge services.
 */
export class DeckGateway {
  private readonly httpServer: HttpServer;
  private readonly wss: WebSocketServer;
  private readonly clients = new Set<WebSocket>();
  private lastStatus: StatusMessage;
  private commandHandler: CommandHandler | undefined;

  constructor(private readonly port: number) {
    this.lastStatus = {
      type: "status",
      agents: [],
      counts: emptyCounts(),
      usage: null,
      bridgeOnline: true,
    };
    this.httpServer = createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "streamdeck-ai-bridge" }));
    });
    this.wss = new WebSocketServer({ server: this.httpServer, path: "/deck" });
    this.wss.on("connection", (socket) => this.onConnection(socket));
  }

  onCommand(handler: CommandHandler): void {
    this.commandHandler = handler;
  }

  async start(): Promise<void> {
    await new Promise<void>((resolve) => {
      this.httpServer.listen(this.port, "127.0.0.1", () => resolve());
    });
  }

  async stop(): Promise<void> {
    for (const client of this.clients) {
      client.close();
    }
    this.clients.clear();
    await new Promise<void>((resolve, reject) => {
      this.wss.close((err) => (err ? reject(err) : resolve()));
    });
    await new Promise<void>((resolve, reject) => {
      this.httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  }

  publishStatus(status: StatusMessage): void {
    this.lastStatus = status;
    this.broadcast(status);
  }

  /** Ask the Cursor extension to run a built-in IDE command. */
  publishIdeAction(action: IdeActionMessage): void {
    this.broadcast(action);
  }

  private broadcast(message: object): void {
    const payload = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === client.OPEN) {
        client.send(payload);
      }
    }
  }

  getLastStatus(): StatusMessage {
    return this.lastStatus;
  }

  clientCount(): number {
    return this.clients.size;
  }

  private onConnection(socket: WebSocket): void {
    this.clients.add(socket);
    socket.send(JSON.stringify(this.lastStatus));
    socket.on("message", (data) => {
      void this.handleRawMessage(data.toString());
    });
    socket.on("close", () => {
      this.clients.delete(socket);
    });
    socket.on("error", () => {
      this.clients.delete(socket);
    });
  }

  private async handleRawMessage(raw: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return;
    }
    let command: CommandMessage;
    try {
      command = parseCommandMessage(parsed);
    } catch {
      return;
    }
    console.log(`[streamdeck-ai] ← ${command.name}`);
    if (this.commandHandler) {
      await this.commandHandler(command);
    }
  }
}
