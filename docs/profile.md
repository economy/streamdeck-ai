# Suggested Stream Deck + profile layout

Device: Stream Deck + (8 keys + 4 dials / touch strip).

## Keys (top row left → right)

| 1 | 2 | 3 | 4 |
|---|---|---|---|
| Approve | Skip | Allowlist | PTT |

| 5 | 6 | 7 | 8 |
|---|---|---|---|
| Focus Agents | Cancel Run | Spawn from Clipboard | Link Usage |

Put **Refresh Status** on a second page or replace a spare dial push. **Link Usage** reads Cursor’s local login for the usage dial.

## Dials / touch strip

| Dial 1 (left) | Dial 2 | Dial 3 | Dial 4 (right) |
|---------------|--------|--------|----------------|
| Agent Status (cycle focus) | Workspace (filter) | Usage | (spare) |

Drag actions from the **Cursor AI** category in the Stream Deck app. Export/import of a `.streamDeckProfile` is left to the user after arranging once — Elgato profiles are machine-specific.

## Tips

- Keep Cursor frontmost when using Approve/Skip/PTT.
- Copy a prompt before pressing **Spawn**.
- If the strip shows `offline`, start the bridge (`task bridge`).
- Status dial lists **IDE chats** (waiting = needs approval). Use **Approve/Skip**, not Cancel.
- If Usage shows `push Link`, press the Usage dial or **Link Usage** while Cursor is signed in.
