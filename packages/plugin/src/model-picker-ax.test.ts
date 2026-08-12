import { describe, expect, it } from "vitest";

import { OPEN_PALETTE_MENU_AS, RAISE_AGENTS_JXA } from "./model-picker-ax.js";

describe("RAISE_AGENTS_JXA", () => {
  it("raises the Agents window without clicking coordinates", () => {
    expect(RAISE_AGENTS_JXA).toContain('actions.byName("AXRaise")');
    expect(RAISE_AGENTS_JXA).toContain("pickAgents");
    expect(RAISE_AGENTS_JXA).not.toContain("hidClick");
    expect(RAISE_AGENTS_JXA).not.toContain("AXPress");
    expect(RAISE_AGENTS_JXA).not.toContain("CGEventCreateMouseEvent");
  });
});

describe("OPEN_PALETTE_MENU_AS", () => {
  it("invokes Help → Command Palette by menu name, not pixels", () => {
    expect(OPEN_PALETTE_MENU_AS).toContain('menu item "Command Palette"');
    expect(OPEN_PALETTE_MENU_AS).toContain('menu "Help"');
    expect(OPEN_PALETTE_MENU_AS).not.toContain("hidClick");
    expect(OPEN_PALETTE_MENU_AS).not.toContain("CGEvent");
  });
});
