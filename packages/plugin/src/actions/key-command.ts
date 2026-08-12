import {
  action,
  KeyDownEvent,
  KeyUpEvent,
  SingletonAction,
  WillAppearEvent,
  streamDeck,
} from "@elgato/streamdeck";
import type { CommandName } from "@streamdeck-ai/shared";

import { bridgeClient } from "../bridge-client.js";
import { pluginIdeKeys } from "../ide-keys.js";

async function sendBridge(
  ev: KeyDownEvent,
  command: CommandName,
): Promise<void> {
  if (!bridgeClient.isConnected()) {
    streamDeck.logger.warn(`bridge offline; dropping ${command}`);
    await ev.action.showAlert();
    return;
  }
  streamDeck.logger.info(`bridge ${command}`);
  bridgeClient.send({ type: "command", name: command });
}

async function runIde(
  ev: KeyDownEvent,
  label: string,
  fn: () => Promise<void>,
): Promise<void> {
  try {
    streamDeck.logger.info(`ide ${label}`);
    await fn();
  } catch {
    await ev.action.showAlert();
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.approve" })
export class ApproveAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Approve");
  }

  override onKeyDown(ev: KeyDownEvent): Promise<void> {
    return runIde(ev, "approve", () => pluginIdeKeys.approve());
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.skip" })
export class SkipAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Skip");
  }

  override onKeyDown(ev: KeyDownEvent): Promise<void> {
    return runIde(ev, "skip", () => pluginIdeKeys.skip());
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.allowlist" })
export class AllowlistAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Allow");
  }

  override onKeyDown(ev: KeyDownEvent): Promise<void> {
    return runIde(ev, "allowlist", () => pluginIdeKeys.allowlist());
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.interrupt" })
export class InterruptAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Interrupt");
  }

  override onKeyDown(ev: KeyDownEvent): Promise<void> {
    return runIde(ev, "forceSubmit", () => pluginIdeKeys.interrupt());
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.new-agent" })
export class NewAgentAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("New\nAgent");
  }

  override onKeyDown(ev: KeyDownEvent): Promise<void> {
    return runIde(ev, "newAgent", () => pluginIdeKeys.newAgent());
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.focus-agents" })
export class FocusAgentsAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Focus\nDial");
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    try {
      streamDeck.logger.info("ide focusDialAgent");
      const ok = await pluginIdeKeys.focusDialAgent();
      if (!ok) {
        await ev.action.showAlert();
      }
    } catch {
      await ev.action.showAlert();
    }
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.multitask" })
export class MultitaskAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Multi\ntask");
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    try {
      streamDeck.logger.info("ide startMultitasking");
      const ok = await pluginIdeKeys.startMultitasking();
      if (!ok) {
        await ev.action.showAlert();
      }
    } catch {
      await ev.action.showAlert();
    }
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.cancel" })
export class CancelAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Cancel");
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    return runIde(ev, "abort", () => pluginIdeKeys.abort());
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.link-usage" })
export class LinkUsageAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Link\nUsage");
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    if (!bridgeClient.isConnected()) {
      streamDeck.logger.warn("bridge offline; dropping linkUsage");
      await ev.action.showAlert();
      return;
    }
    streamDeck.logger.info("bridge linkUsage");
    bridgeClient.send({ type: "command", name: "linkUsage" });
    // Dial feedback is the source of truth; avoid a false OK if fetch fails.
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.spawn" })
export class SpawnAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Spawn");
  }

  override onKeyDown(ev: KeyDownEvent): Promise<void> {
    return sendBridge(ev, "spawnFromClipboard");
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.refresh" })
export class RefreshAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("Refresh");
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    if (!bridgeClient.isConnected()) {
      await sendBridge(ev, "refresh");
      return;
    }
    await sendBridge(ev, "refresh");
    // Visual ack — bridge republishes status in CommandRouter.finally.
    await ev.action.showOk();
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.ptt" })
export class PttAction extends SingletonAction {
  override onWillAppear(ev: WillAppearEvent): void | Promise<void> {
    return ev.action.setTitle("PTT");
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    try {
      streamDeck.logger.info("ide pttStart");
      await pluginIdeKeys.pttStart();
    } catch {
      await ev.action.showAlert();
    }
  }

  override async onKeyUp(_ev: KeyUpEvent): Promise<void> {
    try {
      await pluginIdeKeys.pttEnd();
    } catch {
      // ignore release failures
    }
  }
}
