# PRD: Stream Deck + Cursor Control Surface

## Problem

Multi-agent Cursor workflows require constant mouse/keyboard attention for approve/skip, voice input, and situational awareness (who is waiting, running, or done; usage headroom). A Stream Deck + should act as a dedicated control surface.

## Goals

- Reliable IDE controls: Approve, Skip, Allowlist, press-to-talk (Cursor native voice), Focus Agents
- SDK-first agent status on the touch strip (waiting / running / done / error)
- Optional usage display when credentials exist
- Hybrid: IDE for daily chat control; SDK registry for multi-agent status

## Non-goals (MVP)

- Scraping IDE agent UI for true waiting counts
- Custom Whisper transcription
- Windows/Linux keystroke injection
- Marketplace polish

## Success criteria

- Approve/Skip/PTT work against focused Cursor on macOS
- Spawning an SDK agent from clipboard updates W/R/D counts on the strip
- Bridge offline shows a clear offline state and does not crash the plugin
- Missing usage auth shows `usage --` without blocking controls

## Architecture summary

Thin Stream Deck plugin ↔ localhost WebSocket bridge ↔ IdeController + AgentRegistry + UsageService.
