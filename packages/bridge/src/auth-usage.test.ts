import { describe, expect, it, vi } from "vitest";

import { UsageAuthLinker } from "./usage-auth-linker.js";
import type { UsageFetcher } from "./usage-service.js";

describe("UsageAuthLinker", () => {
  it("rejects empty clipboard after normalize", async () => {
    const linker = new UsageAuthLinker(
      { fetchSummary: async () => null },
      { readText: async () => "   " },
      vi.fn(),
    );
    await expect(linker.linkFromClipboard()).rejects.toThrow(/empty/i);
  });

  it("verifies then saves a normalized token", async () => {
    const save = vi.fn();
    const fetcher: UsageFetcher = {
      fetchSummary: vi.fn(async () => ({
        used: 1,
        limit: 10,
        label: "pro",
        percent: 10,
      })),
    };
    const linker = new UsageAuthLinker(
      fetcher,
      { readText: async () => "WorkosCursorSessionToken=user%3A%3Atok" },
      save,
    );

    const result = await linker.linkFromClipboard();
    expect(result).toEqual({ ok: true, label: "pro", percent: 10 });
    expect(save).toHaveBeenCalledWith("user::tok");
    expect(fetcher.fetchSummary).toHaveBeenCalledWith("user::tok");
  });

  it("fails closed when Cursor rejects the token", async () => {
    const save = vi.fn();
    const linker = new UsageAuthLinker(
      { fetchSummary: async () => null },
      { readText: async () => "bad-token" },
      save,
    );
    await expect(linker.linkFromClipboard()).rejects.toThrow(/rejected/i);
    expect(save).not.toHaveBeenCalled();
  });
});
