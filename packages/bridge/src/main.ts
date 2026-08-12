#!/usr/bin/env node
import { ensureDefaultConfig, loadConfig } from "./config.js";
import { MacOsClipboardReader } from "./clipboard.js";
import { CommandRouter } from "./command-router.js";
import { SessionCursorSdkFactory } from "./cursor-sdk-factory.js";
import { DeckGateway } from "./deck-gateway.js";
import { IdeComposerMirror } from "./ide-composers.js";
import { IdeController } from "./ide-controller.js";
import { IdeModelMirror } from "./ide-models.js";
import { AgentRegistry } from "./agent-registry.js";
import { StatusPublisher } from "./status-publisher.js";
import { UsageService } from "./usage-service.js";

async function main(): Promise<void> {
  ensureDefaultConfig();
  const config = loadConfig();

  const gateway = new DeckGateway(config.port);
  const ide = new IdeController(config);
  const ideAgents = new IdeComposerMirror();
  const ideModels = new IdeModelMirror();
  ideModels.setModelCycle(config.modelCycle);
  const agents = new AgentRegistry(
    config,
    new SessionCursorSdkFactory(),
    new MacOsClipboardReader(),
  );
  const usage = new UsageService(config);
  const publisher = new StatusPublisher(
    gateway,
    ideAgents,
    usage,
    ideModels,
  );
  const router = new CommandRouter(
    ide,
    ideAgents,
    agents,
    usage,
    ideModels,
    () => publisher.publish(),
    (action) => gateway.publishIdeAction(action),
  );

  ideAgents.setOnChange(() => publisher.publish());
  ideModels.setOnChange(() => publisher.publish());
  usage.setOnChange(() => publisher.publish());
  gateway.onCommand((command) => {
    void router.handle(command);
  });

  process.on("unhandledRejection", (err) => {
    console.error("[streamdeck-ai] unhandledRejection:", err);
  });

  await gateway.start();
  ideAgents.start();
  ideModels.start();
  usage.start();
  publisher.publish();

  console.log(
    `[streamdeck-ai] bridge listening on ws://127.0.0.1:${config.port}/deck`,
  );
  console.log(
    `[streamdeck-ai] status strip mirrors IDE composers from Cursor state DB`,
  );
  console.log(
    `[streamdeck-ai] config: ${process.env.HOME}/.config/streamdeck-ai/config.json`,
  );

  const shutdown = async () => {
    console.log("[streamdeck-ai] shutting down…");
    ideAgents.stop();
    ideModels.stop();
    usage.stop();
    await agents.disposeAll();
    await gateway.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err: unknown) => {
  console.error("[streamdeck-ai] fatal:", err);
  process.exit(1);
});
