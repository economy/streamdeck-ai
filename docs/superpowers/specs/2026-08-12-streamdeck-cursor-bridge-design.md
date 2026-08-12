# Design: Stream Deck + Cursor Control Surface

Date: 2026-08-12

## Overview

A thin Elgato Stream Deck + plugin talks to a local TypeScript bridge over WebSocket. The bridge injects Cursor IDE shortcuts and owns a Cursor SDK agent registry used as the status source of truth.

## Architecture

```mermaid
flowchart LR
  Deck[StreamDeckPlus] --> Plugin[packages/plugin]
  Plugin <-->|WS localhost| Bridge[packages/bridge]
  Bridge --> IDE[CursorIDE]
  Bridge --> SDK[CursorSDK]
  Bridge --> Usage[UsageAPI]
```

### Plugin

- Forwards key/dial events as commands
- Renders status via `setTitle` / `setFeedback`
- Holds no long-lived agent state

### Bridge

| Module | Role |
|--------|------|
| IdeController | Activate Cursor; inject Approve/Skip/Allowlist/PTT/Focus |
| AgentRegistry | SDK create/send/cancel; map to waiting/running/done/error |
| UsageService | Optional usage poll; null if unconfigured |
| DeckGateway | WS status push + command receive |
| Config | `~/.config/streamdeck-ai/config.json` |

## Protocol

Bridge → plugin:

```json
{
  "type": "status",
  "agents": [],
  "focusId": "optional",
  "counts": { "waiting": 0, "running": 0, "done": 0, "error": 0 },
  "usage": null
}
```

Plugin → bridge:

```json
{ "type": "command", "name": "approve", "delta": 1 }
```

## Control map

Keys: Approve, Skip, Allowlist, PTT (hold), Focus Agents, Cancel, Spawn from clipboard, Refresh  
Dials: cycle focus, scroll list, reserved, usage toggle  
Strip: W/R/D counts, focused agent name, usage bar when available

## Status mapping (SDK)

| SDK / lifecycle | Deck status |
|-----------------|-------------|
| run.status running | running |
| awaiting user (when surfaced) | waiting |
| finished | done |
| error / cancelled | error |

IDE-only agents are not counted. Multi-agent workflows that need deck status must start via the bridge/SDK.

## Errors

- Bridge down → plugin alert + `bridge offline`
- Cursor not frontmost → best-effort activate then keys
- Usage missing → `usage --`, controls unaffected

## Config

`~/.config/streamdeck-ai/config.json` holds `cursorApiKey`, optional `cursorSessionToken`, `port`, `defaultCwd`, and shortcut overrides. Never bundle secrets in the plugin.
