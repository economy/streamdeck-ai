import { describe, expect, it } from "vitest";

import { resolveModelId } from "./model-resolver.js";

describe("resolveModelId", () => {
  it("uses preferred id when present in the catalog", async () => {
    const id = await resolveModelId("key", "gpt-5.6", {
      list: async () => [{ id: "auto" }, { id: "gpt-5.6" }],
    });
    expect(id).toBe("gpt-5.6");
  });

  it("rejects preferred id missing from a non-empty catalog", async () => {
    await expect(
      resolveModelId("key", "composer-2.5", {
        list: async () => [{ id: "auto" }, { id: "gpt-5.6" }],
      }),
    ).rejects.toThrow(/not in the Cursor model catalog/);
  });

  it("falls back to auto when no preference is set", async () => {
    const id = await resolveModelId("key", undefined, {
      list: async () => [{ id: "gpt-5.6" }, { id: "auto" }],
    });
    expect(id).toBe("auto");
  });

  it("falls back to first catalog entry when no auto model exists", async () => {
    const id = await resolveModelId("key", undefined, {
      list: async () => [{ id: "claude-4.6" }],
    });
    expect(id).toBe("claude-4.6");
  });
});
