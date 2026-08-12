# IDE agent status (live transcripts)

The Status dial mirrors **live IDE agent sessions** from:

`~/.cursor/projects/<project-slug>/agent-transcripts/<id>/<id>.jsonl`

Focus defaults to `cursor/glass.selectedAgent` when present. Chat titles come from `cursorDiskKV` `composerData:{id}.name` (the IDE overview title), not the first user message. Workspace labels resolve via `workspaceStorage/*/workspace.json` to the real folder basename.

Composer headers (`composer.composerHeaders`) are enrichment only (waiting flags) — that index is often stale for Agents-window chats.

## Dial LCD design

All four Stream Deck+ knobs share one hierarchy (200×100):

| Field | Role |
|-------|------|
| `ROLE` (left) | `AGENT` / `USAGE` / `SPACE` / `MODEL` |
| meta (right) | Short chip (counts, bucket, `live`/`pick`) |
| **value** | Large hero — what rotate changes |
| hint | One quiet supporting line |
| bar | Only when meaningful (wait/run or usage %) |

Layouts: `layouts/dial-agent.json`, `dial-usage.json`, `dial-space.json`, `dial-model.json`.

### Agent

- **value** — chat title  
- **meta** — `1 wait` / `2 run` / `idle`  
- **hint** — `press → focus` when dial ≠ IDE selection; else workspace / `ready`  
- **press** — Focus Dial (Alt-list sync)

### Usage

- **value** — focused percent only (`2.2%`)  
- **meta** — `auto` / `api` / `total` (or plan `used/limit` in detail mode)  
- **hint** — peer bucket (`api 1.5%`)  
- **rotate** — cycle focus bucket (value + bar update immediately)  
- **press** — link if unauthed; else toggle plan totals in meta  

Source: `usage-summary` `autoPercentUsed` / `apiPercentUsed` / `totalPercentUsed`.

### Workspace

- **value** — folder name / `all`  
- **meta** — chat count  
- **hint** — `press → focus`  
- **rotate** — filter Status strip (deck-only)

### Model

- **value** — display name (`Cursor Grok 4.5`, `Composer 2.5`, …)  
- **meta** — `live` when dial matches the live chat model; `pick` after you rotate away  
- **hint** — `press → picker`  
- **rotate** — cycle `modelCycle` allowlist (no silent Cursor mutate). Until you rotate, the dial tracks the live model.  
- **press** — F6 (Focus Next Part) then Glass **Select Model** (⌘' / `openModelPicker`). Does not type into chat or click coordinates.  

Default allowlist (intersected with Cursor catalog): `grok-4.6`, `grok-4.5`, `composer-2.5`, `claude-opus-5`, `gpt-5.6-sol`. Override via `modelCycle` in `~/.config/streamdeck-ai/config.json`.

There is no reliable silent “set model on current Glass chat” API; the picker is the apply path.

## Keys

- **Interrupt** — ⌘↩ force-submit (abort current turn and send the box / queue)  
- **Cancel** — Ctrl+C abort current turn without sending  
- **New Agent** — ⌘⇧I (Glass secondary; ⌘⇧L is Loom’s capture shortcut)  
- **Start Multitasking** — clicks the queue-tray **Start Multitasking** button (alerts if the queue is empty)  
- **PTT / Approve / Skip** — active Cursor chat  
- **Refresh** — republish IDE status + usage (+ model)

Unofficial — can break when Cursor changes on-disk layout.
