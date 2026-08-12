# Manual device checklist

Prerequisites: bridge running, plugin linked, Accessibility granted, `cursorApiKey` set.

1. **Bridge health** — open `http://127.0.0.1:3210/` → `{"ok":true,…}`; strip not `offline`.
2. **Approve** — trigger a Cursor terminal approval prompt; press Approve → command runs.
3. **Skip** — trigger approval; press Skip → command skipped.
4. **PTT** — hold PTT in a Cursor chat → voice recording starts; release → stops.
5. **Spawn** — copy `Summarize this repository in one sentence`; press Spawn → Status dial shows `R1` and a name.
6. **Cycle focus** — spawn a second agent; rotate Status dial → focused name changes.
7. **Cancel** — with a running agent focused, press Cancel → count moves toward error/cancelled.
8. **Usage** — while signed into Cursor, press **Link Usage** (or push Usage when it says `push Link`); dial shows plan % without browser cookie paste.
9. **Cancel** — only affects a focused **Spawn** SDK run. Pressing Cancel during IDE chat should flash alert and do nothing to the chat.
9. **Reconnect** — quit bridge; strip goes offline; restart bridge; strip recovers without reloading Stream Deck.
