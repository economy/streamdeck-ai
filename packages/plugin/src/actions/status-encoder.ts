import streamDeck, {
  action,
  DialDownEvent,
  DialRotateEvent,
  SingletonAction,
  TouchTapEvent,
  WillAppearEvent,
} from "@elgato/streamdeck";
import type { StatusMessage } from "@streamdeck-ai/shared";

import { bridgeClient } from "../bridge-client.js";
import { setDialFeedback, truncate, useDialLayout } from "../dial-feedback.js";
import { pluginIdeKeys } from "../ide-keys.js";

async function runFocusDial(action: {
  showAlert: () => Promise<void>;
}): Promise<void> {
  try {
    streamDeck.logger.info("ide focusDialAgent (dial press)");
    const ok = await pluginIdeKeys.focusDialAgent();
    if (!ok) {
      await action.showAlert();
    }
  } catch {
    await action.showAlert();
  }
}

function focusedAgent(status: StatusMessage) {
  return (
    status.agents.find((a) => a.id === status.focusId) ?? status.agents[0]
  );
}

function agentMeta(status: StatusMessage): string {
  if (!status.bridgeOnline) {
    return "offline";
  }
  const { waiting, running } = status.counts;
  if (waiting > 0) {
    return waiting === 1 ? "1 wait" : `${waiting} wait`;
  }
  if (running > 0) {
    return running === 1 ? "1 run" : `${running} run`;
  }
  return "idle";
}

function agentHint(status: StatusMessage): string {
  const focused = focusedAgent(status);
  if (!focused) {
    return status.bridgeOnline ? "no chats" : "offline";
  }
  if (
    status.ideSelectedId &&
    status.focusId &&
    status.ideSelectedId !== status.focusId
  ) {
    return "press → focus";
  }
  return status.workspaceLabel?.trim() || "ready";
}

function agentBar(status: StatusMessage): number {
  if (status.counts.waiting > 0) {
    return 100;
  }
  if (status.counts.running > 0) {
    return 55;
  }
  return 0;
}

function formatPercent(value: number | null | undefined): string {
  if (value == null) {
    return "--";
  }
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

@action({ UUID: "com.freerun.streamdeck-ai.status" })
export class StatusEncoderAction extends SingletonAction {
  private unsubscribe: (() => void) | undefined;

  override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await useDialLayout(ev, "layouts/dial-agent.json");
    this.unsubscribe?.();
    this.unsubscribe = bridgeClient.onStatus((status) => {
      void this.render(ev, status);
    });
  }

  override onDialRotate(ev: DialRotateEvent): void | Promise<void> {
    bridgeClient.send({
      type: "command",
      name: "cycleFocus",
      delta: ev.payload.ticks,
    });
  }

  override onDialDown(ev: DialDownEvent): Promise<void> {
    return runFocusDial(ev.action);
  }

  override onTouchTap(ev: TouchTapEvent): Promise<void> {
    return runFocusDial(ev.action);
  }

  private async render(
    ev: WillAppearEvent,
    status: StatusMessage,
  ): Promise<void> {
    const agent = focusedAgent(status);
    await setDialFeedback(ev, {
      role: "AGENT",
      meta: agentMeta(status),
      value: truncate(agent?.name ?? "no chats", 28),
      hint: agentHint(status),
      bar: agentBar(status),
    });
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.usage" })
export class UsageEncoderAction extends SingletonAction {
  private unsubscribe: (() => void) | undefined;

  override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await useDialLayout(ev, "layouts/dial-usage.json");
    this.unsubscribe?.();
    this.unsubscribe = bridgeClient.onStatus((status) => {
      void this.render(ev, status);
    });
  }

  override onDialRotate(ev: DialRotateEvent): void | Promise<void> {
    bridgeClient.send({
      type: "command",
      name: "cycleUsageFocus",
      delta: ev.payload.ticks,
    });
  }

  override onDialDown(_ev: DialDownEvent): void | Promise<void> {
    this.pushUsageAction();
  }

  override onTouchTap(_ev: TouchTapEvent): void | Promise<void> {
    this.pushUsageAction();
  }

  private pushUsageAction(): void {
    const status = bridgeClient.getStatus();
    if (
      status.usageState === "missing_token" ||
      status.usageState === "fetch_failed"
    ) {
      bridgeClient.send({ type: "command", name: "linkUsage" });
      return;
    }
    bridgeClient.send({ type: "command", name: "toggleUsageDetail" });
  }

  private async render(
    ev: WillAppearEvent,
    status: StatusMessage,
  ): Promise<void> {
    if (!status.bridgeOnline) {
      await setDialFeedback(ev, {
        role: "USAGE",
        meta: "—",
        value: "offline",
        hint: "bridge down",
        bar: 0,
      });
      return;
    }
    if (status.usageState === "missing_token") {
      await setDialFeedback(ev, {
        role: "USAGE",
        meta: "link",
        value: "—",
        hint: "press → link",
        bar: 0,
      });
      return;
    }
    if (status.usageState === "fetch_failed" || !status.usage) {
      await setDialFeedback(ev, {
        role: "USAGE",
        meta: "error",
        value: "—",
        hint: "press refresh",
        bar: 0,
      });
      return;
    }
    const usage = status.usage;
    const focus = usage.focus ?? "auto";
    const peerFocus = focus === "auto" ? "api" : "auto";
    const peerPercent =
      peerFocus === "auto" ? usage.autoPercent : usage.apiPercent;
    const detailMeta =
      usage.label.includes("/") || /\d/.test(usage.label)
        ? truncate(usage.label, 14)
        : focus;
    await setDialFeedback(ev, {
      role: "USAGE",
      meta: detailMeta,
      value: formatPercent(usage.percent),
      hint: `${peerFocus} ${formatPercent(peerPercent)}`,
      bar: Math.round(usage.percent ?? 0),
    });
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.workspace" })
export class WorkspaceEncoderAction extends SingletonAction {
  private unsubscribe: (() => void) | undefined;

  override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await useDialLayout(ev, "layouts/dial-space.json");
    this.unsubscribe?.();
    this.unsubscribe = bridgeClient.onStatus((status) => {
      void this.render(ev, status);
    });
  }

  override onDialRotate(ev: DialRotateEvent): void | Promise<void> {
    bridgeClient.send({
      type: "command",
      name: "cycleWorkspace",
      delta: ev.payload.ticks,
    });
  }

  override onDialDown(ev: DialDownEvent): Promise<void> {
    return runFocusDial(ev.action);
  }

  override onTouchTap(ev: TouchTapEvent): Promise<void> {
    return runFocusDial(ev.action);
  }

  private async render(
    ev: WillAppearEvent,
    status: StatusMessage,
  ): Promise<void> {
    const label = status.workspaceLabel?.trim() || "all";
    const count = status.agents.length;
    await setDialFeedback(ev, {
      role: "SPACE",
      meta: count === 1 ? "1 chat" : `${count} chats`,
      value: truncate(label, 22),
      hint: "press → focus",
    });
  }
}

@action({ UUID: "com.freerun.streamdeck-ai.model" })
export class ModelEncoderAction extends SingletonAction {
  private unsubscribe: (() => void) | undefined;

  override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await useDialLayout(ev, "layouts/dial-model.json");
    this.unsubscribe?.();
    this.unsubscribe = bridgeClient.onStatus((status) => {
      void this.render(ev, status);
    });
  }

  override onDialRotate(ev: DialRotateEvent): void | Promise<void> {
    bridgeClient.send({
      type: "command",
      name: "cycleModel",
      delta: ev.payload.ticks,
    });
  }

  override async onDialDown(ev: DialDownEvent): Promise<void> {
    await this.openPicker(ev.action);
  }

  override async onTouchTap(ev: TouchTapEvent): Promise<void> {
    await this.openPicker(ev.action);
  }

  private async openPicker(action: {
    showAlert: () => Promise<void>;
  }): Promise<void> {
    try {
      streamDeck.logger.info("ide openModelPicker");
      bridgeClient.send({ type: "command", name: "applyModel" });
      await pluginIdeKeys.openModelPicker();
    } catch {
      await action.showAlert();
    }
  }

  private async render(
    ev: WillAppearEvent,
    status: StatusMessage,
  ): Promise<void> {
    const pending = status.modelPendingId;
    const live = status.modelId;
    const pendingDiffers = Boolean(pending && live && pending !== live);
    const displayLabel =
      status.modelPendingLabel ??
      status.modelLabel ??
      status.modelPendingId ??
      status.modelId ??
      "—";
    await setDialFeedback(ev, {
      role: "MODEL",
      meta: pendingDiffers ? "pick" : "live",
      value: truncate(displayLabel, 22),
      hint: pendingDiffers
        ? truncate(`IDE: ${status.modelLabel ?? status.modelId ?? "?"}`, 24)
        : "press → picker",
    });
  }
}
