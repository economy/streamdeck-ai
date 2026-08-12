import { describe, expect, it } from "vitest";

import {
  modelChipClickPoint,
  modelPickerNeedles,
  pickAgentsWindow,
  pickModelPickerHit,
  pickNamedHit,
  resolveModelPickerClick,
} from "./model-picker-target.js";

describe("modelPickerNeedles", () => {
  it("prefers the chip label without the Cursor prefix", () => {
    const needles = modelPickerNeedles("Cursor Grok 4.6 High Fast");
    expect(needles[0]).toBe("Grok 4.6 High Fast");
    expect(needles).toContain("Grok");
    expect(needles).toContain("Select Model");
    expect(needles).not.toContain("Cursor");
    expect(needles).not.toContain("High");
    expect(needles).not.toContain("Fast");
  });

  it("keeps distinctive model family tokens", () => {
    expect(modelPickerNeedles("Composer 2.5")).toContain("Composer");
    expect(modelPickerNeedles("Claude Opus 5")).toEqual(
      expect.arrayContaining(["Claude", "Opus"]),
    );
    expect(modelPickerNeedles("GPT 5.6")).toContain("GPT");
  });

  it("still has the tooltip title when the live label is missing", () => {
    expect(modelPickerNeedles(undefined)).toEqual(["Select Model"]);
  });
});

describe("modelChipClickPoint", () => {
  it("aims at the centered 840px composer, not the sidebar", () => {
    const p = modelChipClickPoint({ x: 1720, y: 30, w: 1720, h: 1410 });
    // chat pane 1472px → composer left 2284 → chip ~2356
    expect(p.x).toBeGreaterThan(2280);
    expect(p.x).toBeLessThan(2420);
    expect(p.y).toBeGreaterThan(30 + 1410 - 80);
    expect(p.y).toBeLessThan(30 + 1410 - 50);
  });
});

describe("pickModelPickerHit", () => {
  const win = { x: 100, y: 80, w: 1400, h: 900 };

  it("picks the footer chip, not the agent list or transcript", () => {
    const hit = pickModelPickerHit(
      [
        { x: 120, y: 850, name: "Grok notes", role: "button" },
        { x: 420, y: 300, name: "Grok 4.6", role: "button" },
        { x: 430, y: 850, name: "Cursor Grok 4.6 High Fast", role: "group" },
      ],
      win,
    );
    expect(hit?.name).toBe("Cursor Grok 4.6 High Fast");
  });

  it("ignores Grok mentions above the composer footer", () => {
    const hit = pickModelPickerHit(
      [{ x: 430, y: 300, name: "Grok 4.6", role: "static text" }],
      win,
    );
    expect(hit).toBeUndefined();
  });
});

describe("resolveModelPickerClick", () => {
  it("clicks the AX chip when a matching button exists", () => {
    const click = resolveModelPickerClick(
      {
        win: { x: 100, y: 80, w: 1400, h: 900 },
        hits: [
          {
            x: 400,
            y: 840,
            w: 180,
            h: 24,
            name: "Cursor Grok 4.6 High Fast",
            role: "button",
          },
        ],
      },
      modelPickerNeedles("Cursor Grok 4.6 High Fast"),
    );
    expect(click.via).toBe("ax");
    expect(click.x).toBe(490);
    expect(click.y).toBe(852);
  });

  it("falls back to footer coordinates when AX has no chip", () => {
    const bounds = { x: 100, y: 80, w: 1400, h: 900 };
    const click = resolveModelPickerClick({ win: bounds, hits: [] }, ["Grok"]);
    expect(click.via).toBe("coords");
    expect(click).toMatchObject(modelChipClickPoint(bounds));
  });
});

describe("pickNamedHit", () => {
  const win = { x: 100, y: 80, w: 1400, h: 900 };

  it("picks the Start Multitasking button in the chat pane", () => {
    const hit = pickNamedHit(
      [
        { x: 120, y: 400, name: "Start Multitasking", role: "button" },
        { x: 900, y: 640, name: "Start Multitasking", role: "button" },
      ],
      win,
    );
    expect(hit?.x).toBe(900);
  });
});

describe("pickAgentsWindow", () => {
  it("prefers the Agents window over the editor", () => {
    const chosen = pickAgentsWindow([
      { name: "streamdeck-ai — ide-keys.ts", x: 0, y: 0, w: 800, h: 600 },
      { name: "Cursor Agents", x: 1720, y: 0, w: 840, h: 1440 },
    ]);
    expect(chosen?.name).toBe("Cursor Agents");
  });
});
