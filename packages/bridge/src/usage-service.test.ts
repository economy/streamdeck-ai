import { describe, expect, it, vi } from "vitest";

import { BridgeConfigSchema } from "./config.js";
import { UsageService } from "./usage-service.js";

describe("UsageService", () => {
  it("returns null when no session token is configured", async () => {
    const onChange = vi.fn();
    const fetcher = { fetchSummary: vi.fn() };
    const usage = new UsageService(
      BridgeConfigSchema.parse({}),
      fetcher,
      () => undefined,
    );
    usage.setOnChange(onChange);
    await usage.refresh();
    expect(usage.getUsage()).toBeNull();
    expect(usage.getUsageState()).toBe("missing_token");
    expect(fetcher.fetchSummary).not.toHaveBeenCalled();
    // Already missing_token with null usage — do not spam republishes.
    expect(onChange).not.toHaveBeenCalled();
  });

  it("stores fetched usage when token exists", async () => {
    const fetcher = {
      fetchSummary: vi.fn(async () => ({
        used: 1,
        limit: 10,
        label: "pro",
        percent: 10,
        autoPercent: 2,
        apiPercent: 8,
        totalPercent: 10,
      })),
    };
    const usage = new UsageService(
      BridgeConfigSchema.parse({ cursorSessionToken: "tok" }),
      fetcher,
      () => undefined,
    );
    await usage.refresh();
    // Default focus is auto.
    expect(usage.getUsage()?.percent).toBe(2);
    expect(usage.getUsage()?.autoPercent).toBe(2);
    expect(usage.getUsage()?.apiPercent).toBe(8);
    expect(usage.getUsageState()).toBe("ready");
  });

  it("cycles usage focus across auto / api / total", async () => {
    const usage = new UsageService(
      BridgeConfigSchema.parse({ cursorSessionToken: "tok" }),
      {
        fetchSummary: async () => ({
          used: 1,
          limit: 10,
          label: "ultra",
          percent: 10,
          autoPercent: 2,
          apiPercent: 8,
          totalPercent: 10,
        }),
      },
      () => undefined,
    );
    await usage.refresh();
    expect(usage.getFocus()).toBe("auto");
    usage.cycleFocus(1);
    expect(usage.getFocus()).toBe("api");
    expect(usage.getUsage()?.percent).toBe(8);
    usage.cycleFocus(1);
    expect(usage.getFocus()).toBe("total");
    expect(usage.getUsage()?.percent).toBe(10);
  });

  it("picks up a newly linked token from the resolver without restart", async () => {
    let linked: string | undefined;
    const fetcher = {
      fetchSummary: vi.fn(async () => ({
        used: 2,
        limit: 10,
        label: "pro",
        percent: 20,
      })),
    };
    const usage = new UsageService(BridgeConfigSchema.parse({}), fetcher, () => linked);
    await usage.refresh();
    expect(usage.getUsageState()).toBe("missing_token");

    linked = "fresh-token";
    await usage.refresh();
    expect(usage.getUsageState()).toBe("ready");
    expect(fetcher.fetchSummary).toHaveBeenCalledWith("fresh-token");
  });

  it("toggles detail mode", () => {
    const usage = new UsageService(BridgeConfigSchema.parse({}), {
      fetchSummary: async () => null,
    });
    expect(usage.isDetail()).toBe(false);
    usage.toggleDetail();
    expect(usage.isDetail()).toBe(true);
  });

});
