import { afterEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";

import { emptyCounts } from "@streamdeck-ai/shared";

import { DeckGateway } from "./deck-gateway.js";

describe("DeckGateway", () => {
  let gateway: DeckGateway | undefined;

  afterEach(async () => {
    await gateway?.stop();
    gateway = undefined;
  });

  it("sends initial status and handles commands", async () => {
    gateway = new DeckGateway(13210);
    const handler = vi.fn(async () => undefined);
    gateway.onCommand(handler);
    await gateway.start();

    await new Promise<void>((resolve, reject) => {
      const socket = new WebSocket("ws://127.0.0.1:13210/deck");
      let sawStatus = false;
      socket.on("open", () => {
        socket.send(JSON.stringify({ type: "command", name: "refresh" }));
      });
      socket.on("message", (data) => {
        const msg = JSON.parse(data.toString()) as { type: string };
        if (msg.type === "status") {
          sawStatus = true;
        }
        if (sawStatus && handler.mock.calls.length > 0) {
          socket.close();
          resolve();
        }
      });
      socket.on("error", reject);
      setTimeout(() => {
        gateway?.publishStatus({
          type: "status",
          agents: [],
          counts: emptyCounts(),
          usage: null,
          bridgeOnline: true,
        });
      }, 50);
    });

    expect(handler).toHaveBeenCalledWith({
      type: "command",
      name: "refresh",
    });
  });
});
