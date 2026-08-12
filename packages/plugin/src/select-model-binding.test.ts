import { describe, expect, it } from "vitest";

import {
  FOCUS_NEXT_PART_SHORTCUT,
  SELECT_MODEL_COMMAND,
  SELECT_MODEL_SHORTCUT,
} from "./select-model-binding.js";

describe("Glass Select Model keys", () => {
  it("uses built-in F6 then ⌘' (openModelPicker), not a user chord", () => {
    expect(SELECT_MODEL_COMMAND).toBe("openModelPicker");
    expect(FOCUS_NEXT_PART_SHORTCUT).toEqual({ key: "f6", modifiers: [] });
    expect(SELECT_MODEL_SHORTCUT).toEqual({
      key: "'",
      modifiers: ["command"],
    });
  });
});
