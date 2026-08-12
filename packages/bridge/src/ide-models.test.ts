import { describe, expect, it } from "vitest";

import { DEFAULT_MODEL_CYCLE, prettifyModelId } from "./ide-models.js";

describe("prettifyModelId", () => {
  it("maps default to Auto", () => {
    expect(prettifyModelId("default")).toBe("Auto");
  });

  it("prettifies slug ids", () => {
    expect(prettifyModelId("grok-4.5")).toContain("Grok");
    expect(prettifyModelId("claude-opus-5").toLowerCase()).toContain("opus");
  });
});

describe("DEFAULT_MODEL_CYCLE", () => {
  it("matches the common Glass-enabled set", () => {
    expect([...DEFAULT_MODEL_CYCLE]).toEqual([
      "grok-4.6",
      "grok-4.5",
      "composer-2.5",
      "claude-opus-5",
      "gpt-5.6-sol",
    ]);
  });
});
