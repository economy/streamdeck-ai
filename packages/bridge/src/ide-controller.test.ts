import { describe, expect, it, vi } from "vitest";

import { BridgeConfigSchema } from "./config.js";
import { IdeController, type KeystrokeRunner } from "./ide-controller.js";

describe("IdeController", () => {
  it("activates Cursor then sends approve keystroke", async () => {
    const runner: KeystrokeRunner = {
      activateApp: vi.fn(async () => undefined),
      keystroke: vi.fn(async () => undefined),
      keyDown: vi.fn(async () => undefined),
      keyUp: vi.fn(async () => undefined),
    };
    const ide = new IdeController(BridgeConfigSchema.parse({}), runner);
    await ide.approve();
    expect(runner.activateApp).toHaveBeenCalledWith("Cursor");
    expect(runner.keystroke).toHaveBeenCalledWith({
      key: "return",
      modifiers: [],
    });
  });

  it("holds and releases PTT without double-down", async () => {
    const runner: KeystrokeRunner = {
      activateApp: vi.fn(async () => undefined),
      keystroke: vi.fn(async () => undefined),
      keyDown: vi.fn(async () => undefined),
      keyUp: vi.fn(async () => undefined),
    };
    const ide = new IdeController(BridgeConfigSchema.parse({}), runner);
    await ide.pttStart();
    await ide.pttStart();
    await ide.pttEnd();
    expect(runner.keyDown).toHaveBeenCalledOnce();
    expect(runner.keyUp).toHaveBeenCalledOnce();
  });

  it("clears PTT hold even when keyUp fails after Cursor restarts", async () => {
    const runner: KeystrokeRunner = {
      activateApp: vi.fn(async () => undefined),
      keystroke: vi.fn(async () => undefined),
      keyDown: vi.fn(async () => undefined),
      keyUp: vi.fn(async () => {
        throw new Error("Cursor not running");
      }),
    };
    const ide = new IdeController(BridgeConfigSchema.parse({}), runner);
    await ide.pttStart();
    await expect(ide.pttEnd()).rejects.toThrow("Cursor not running");
    // Next start should be allowed — hold was cleared.
    await ide.pttStart();
    expect(runner.keyDown).toHaveBeenCalledTimes(2);
  });

  it("does not leave PTT held when activate fails mid-restart", async () => {
    const runner: KeystrokeRunner = {
      activateApp: vi.fn(async () => {
        throw new Error("Cursor restarting");
      }),
      keystroke: vi.fn(async () => undefined),
      keyDown: vi.fn(async () => undefined),
      keyUp: vi.fn(async () => undefined),
    };
    const ide = new IdeController(BridgeConfigSchema.parse({}), runner);
    await expect(ide.pttStart()).rejects.toThrow("Cursor restarting");
    expect(runner.keyDown).not.toHaveBeenCalled();
    ide.resetTransientState();
  });
});
