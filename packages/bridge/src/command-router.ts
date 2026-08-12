import type { CommandMessage, IdeActionMessage } from "@streamdeck-ai/shared";

import type { AgentRegistry } from "./agent-registry.js";
import type { IdeComposerMirror } from "./ide-composers.js";
import type { IdeController } from "./ide-controller.js";
import type { IdeModelMirror } from "./ide-models.js";
import type { UsageService } from "./usage-service.js";

export type StatusPublisher = () => void;
export type IdeActionPublisher = (action: IdeActionMessage) => void;

/**
 * Routes deck commands to IDE controls, IDE composer mirror, or SDK helpers.
 */
export class CommandRouter {
  constructor(
    private readonly ide: IdeController,
    private readonly ideAgents: IdeComposerMirror,
    private readonly agents: AgentRegistry,
    private readonly usage: UsageService,
    private readonly ideModels: IdeModelMirror,
    private readonly publish: StatusPublisher,
    private readonly publishIdeAction: IdeActionPublisher = () => undefined,
  ) {}

  async handle(command: CommandMessage): Promise<void> {
    try {
      await this.dispatch(command);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        `[streamdeck-ai] command "${command.name}" failed: ${message}`,
      );
    } finally {
      this.publish();
    }
  }

  private async dispatch(command: CommandMessage): Promise<void> {
    switch (command.name) {
      case "approve":
        await this.ide.approve();
        break;
      case "skip":
        await this.ide.skip();
        break;
      case "allowlist":
        await this.ide.allowlist();
        break;
      case "pttStart":
        await this.ide.pttStart();
        break;
      case "pttEnd":
        await this.ide.pttEnd();
        break;
      case "focusAgents":
        await this.ide.focusAgents();
        break;
      case "cancel": {
        // IDE composers cannot be cancelled via SDK — Approve/Skip is the control path.
        throw new Error(
          "Cancel is SDK-only. For IDE agents use Skip/Esc or stop in Cursor. Status strip mirrors IDE chats.",
        );
      }
      case "spawnFromClipboard":
        await this.agents.spawnFromClipboard();
        break;
      case "refresh":
        this.ideAgents.refresh();
        this.ideModels.refresh();
        await this.usage.refresh();
        break;
      case "cycleFocus":
        this.ideAgents.cycleFocus(command.delta ?? 1);
        break;
      case "cycleWorkspace":
        this.ideAgents.cycleWorkspace(command.delta ?? 1);
        break;
      case "scrollList":
        this.ideAgents.scrollList(command.delta ?? 1);
        break;
      case "toggleUsageDetail":
        this.usage.toggleDetail();
        break;
      case "cycleUsageFocus":
        this.usage.cycleFocus(command.delta ?? 1);
        break;
      case "cycleModel":
        this.ideModels.cycle(command.delta ?? 1);
        break;
      case "applyModel": {
        const modelId = this.ideModels.applyTargetId();
        this.ideModels.apply();
        if (modelId) {
          // Prefer Cursor's built-in switch; extension also opens the picker.
          this.publishIdeAction({
            type: "ideAction",
            name: "switchModel",
            modelId,
          });
        } else {
          this.publishIdeAction({
            type: "ideAction",
            name: "openModelPicker",
          });
        }
        break;
      }
      case "linkUsage": {
        const ok = await this.usage.linkFromCursorLocal();
        if (!ok) {
          throw new Error(
            "Could not link usage from Cursor login (is Cursor signed in?)",
          );
        }
        break;
      }
      default: {
        const _exhaustive: never = command.name;
        void _exhaustive;
      }
    }
  }
}
