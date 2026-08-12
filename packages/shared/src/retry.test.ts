import { describe, expect, it, vi } from "vitest";

import { retryAsync } from "./retry.js";

describe("retryAsync", () => {
  it("returns on first success", async () => {
    const fn = vi.fn(async () => 42);
    await expect(retryAsync(fn, { attempts: 3, delayMs: 1 })).resolves.toBe(42);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("retries until success", async () => {
    let n = 0;
    const value = await retryAsync(
      async () => {
        n += 1;
        if (n < 3) {
          throw new Error("not yet");
        }
        return "ok";
      },
      { attempts: 5, delayMs: 1 },
    );
    expect(value).toBe("ok");
    expect(n).toBe(3);
  });

  it("throws last error after attempts", async () => {
    await expect(
      retryAsync(
        async () => {
          throw new Error("nope");
        },
        { attempts: 2, delayMs: 1 },
      ),
    ).rejects.toThrow("nope");
  });
});
