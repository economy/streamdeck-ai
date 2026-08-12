import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  IdeComposerMirror,
  labelForProjectSlug,
  mapSessionsToSnaps,
  nameFromTranscriptFile,
  pathToProjectSlug,
  scanTranscriptSessions,
  workspacesFromSessions,
} from "./ide-composers.js";

describe("path/label helpers", () => {
  it("encodes fs paths to Cursor project slugs", () => {
    expect(pathToProjectSlug("/Users/ecology/Documents/freerun/streamdeck-ai")).toBe(
      "Users-ecology-Documents-freerun-streamdeck-ai",
    );
  });

  it("labels from real folder basename when mapped", () => {
    const map = new Map([
      [
        "Users-ecology-Documents-freerun-streamdeck-ai",
        "/Users/ecology/Documents/freerun/streamdeck-ai",
      ],
    ]);
    expect(
      labelForProjectSlug(
        "Users-ecology-Documents-freerun-streamdeck-ai",
        map,
      ),
    ).toBe("streamdeck-ai");
  });
});

describe("mapSessionsToSnaps", () => {
  const now = 1_000_000;

  it("prefers composerData overview name over first user message", () => {
    const snaps = mapSessionsToSnaps(
      [
        {
          id: "sel",
          projectSlug: "proj-a",
          mtimeMs: now,
          name: "I just bought an elgato",
        },
      ],
      [],
      new Map([
        ["sel", { name: "Elgato Stream Deck customization" }],
      ]),
      "sel",
      now,
    );
    expect(snaps[0]?.name).toBe("Elgato Stream Deck customization");
  });

  it("marks selected and recent sessions as running", () => {
    const snaps = mapSessionsToSnaps(
      [
        {
          id: "sel",
          projectSlug: "proj-a",
          mtimeMs: now - 999_999,
          name: "Selected chat",
        },
        {
          id: "hot",
          projectSlug: "proj-a",
          mtimeMs: now - 10_000,
          name: "Hot chat",
        },
        {
          id: "old",
          projectSlug: "proj-b",
          mtimeMs: now - 999_999,
          name: "Old chat",
        },
      ],
      [],
      new Map(),
      "sel",
      now,
    );
    expect(snaps.find((s) => s.id === "sel")?.status).toBe("running");
    expect(snaps.find((s) => s.id === "hot")?.status).toBe("running");
    expect(snaps.find((s) => s.id === "old")?.status).toBe("done");
  });
});

describe("transcript scan + mirror", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("scans project transcripts and extracts user_query names", () => {
    const root = mkdtempSync(join(tmpdir(), "proj-"));
    dirs.push(root);
    const id = "abc-123";
    const sessionDir = join(
      root,
      "Users-ecology-Documents-demo",
      "agent-transcripts",
      id,
    );
    mkdirSync(sessionDir, { recursive: true });
    const file = join(sessionDir, `${id}.jsonl`);
    writeFileSync(
      file,
      `${JSON.stringify({
        role: "user",
        message: {
          content: [
            {
              type: "text",
              text: "<user_query>\nFix the dial text\n</user_query>",
            },
          ],
        },
      })}\n`,
      "utf8",
    );

    expect(nameFromTranscriptFile(file, id)).toBe("Fix the dial text");
    const sessions = scanTranscriptSessions(root);
    expect(sessions).toHaveLength(1);
    expect(workspacesFromSessions(sessions).map((w) => w.label)).toEqual([
      "all",
      "demo",
    ]);
  });

  it("filters agents by workspace selection", () => {
    const mirror = new IdeComposerMirror(
      () => [
        {
          id: "a",
          projectSlug: "Users-ecology-Documents-alpha",
          mtimeMs: Date.now(),
          name: "Alpha chat",
        },
        {
          id: "b",
          projectSlug: "Users-ecology-Documents-beta",
          mtimeMs: Date.now() - 10_000,
          name: "Beta chat",
        },
      ],
      () => [],
      () => "a",
      60_000,
    );
    mirror.refresh();
    expect(mirror.snapshot().agents).toHaveLength(2);
    mirror.cycleWorkspace(1);
    const snap = mirror.snapshot();
    expect(snap.workspaceSlug.length).toBeGreaterThan(0);
    expect(snap.agents).toHaveLength(1);
    expect(snap.agents[0]?.cwd).toBe(snap.workspaceSlug);
  });
});
