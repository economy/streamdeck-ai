import type { StatusMessage } from "@streamdeck-ai/shared";

import type { DeckGateway } from "./deck-gateway.js";
import type { IdeComposerMirror } from "./ide-composers.js";
import type { IdeModelMirror } from "./ide-models.js";
import type { UsageService } from "./usage-service.js";

/**
 * Builds and publishes a status snapshot to connected deck clients.
 * Agent strip mirrors IDE composers (not SDK Spawn agents).
 */
export class StatusPublisher {
  constructor(
    private readonly gateway: DeckGateway,
    private readonly ideAgents: IdeComposerMirror,
    private readonly usage: UsageService,
    private readonly ideModels: IdeModelMirror,
  ) {}

  publish(): void {
    const snap = this.ideAgents.snapshot();
    const model = this.ideModels.snapshot();
    const message: StatusMessage = {
      type: "status",
      agents: snap.agents,
      counts: snap.counts,
      usage: this.usage.getUsage(),
      usageState: this.usage.getUsageState(),
      workspaceLabel: snap.workspaceLabel,
      workspaceSlug: snap.workspaceSlug,
      bridgeOnline: true,
      ...(snap.focusId ? { focusId: snap.focusId } : {}),
      ...(snap.ideSelectedId ? { ideSelectedId: snap.ideSelectedId } : {}),
      ...(model.modelId ? { modelId: model.modelId } : {}),
      ...(model.modelLabel ? { modelLabel: model.modelLabel } : {}),
      ...(model.modelPendingId
        ? { modelPendingId: model.modelPendingId }
        : {}),
      ...(model.modelPendingLabel
        ? { modelPendingLabel: model.modelPendingLabel }
        : {}),
    };
    this.gateway.publishStatus(message);
  }
}
