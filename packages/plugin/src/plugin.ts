import streamDeck from "@elgato/streamdeck";

import {
  AllowlistAction,
  ApproveAction,
  CancelAction,
  FocusAgentsAction,
  InterruptAction,
  LinkUsageAction,
  NewAgentAction,
  PttAction,
  RefreshAction,
  SkipAction,
  SpawnAction,
  MultitaskAction,
} from "./actions/key-command.js";
import {
  ModelEncoderAction,
  StatusEncoderAction,
  UsageEncoderAction,
  WorkspaceEncoderAction,
} from "./actions/status-encoder.js";
import { bridgeClient } from "./bridge-client.js";
import { IDE_KEYS_BUILD } from "./ide-keys.js";

streamDeck.logger.info(`streamdeck-ai plugin ide-keys build=${IDE_KEYS_BUILD}`);

streamDeck.actions.registerAction(new ApproveAction());
streamDeck.actions.registerAction(new SkipAction());
streamDeck.actions.registerAction(new AllowlistAction());
streamDeck.actions.registerAction(new InterruptAction());
streamDeck.actions.registerAction(new NewAgentAction());
streamDeck.actions.registerAction(new MultitaskAction());
streamDeck.actions.registerAction(new PttAction());
streamDeck.actions.registerAction(new FocusAgentsAction());
streamDeck.actions.registerAction(new CancelAction());
streamDeck.actions.registerAction(new SpawnAction());
streamDeck.actions.registerAction(new LinkUsageAction());
streamDeck.actions.registerAction(new RefreshAction());
streamDeck.actions.registerAction(new StatusEncoderAction());
streamDeck.actions.registerAction(new UsageEncoderAction());
streamDeck.actions.registerAction(new WorkspaceEncoderAction());
streamDeck.actions.registerAction(new ModelEncoderAction());

try {
  bridgeClient.start();
} catch (err) {
  streamDeck.logger.error("Failed to start bridge client", err);
}

void streamDeck.connect();
