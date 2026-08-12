import { describe, expect, it } from "vitest";

import { AltAgentMap } from "./alt-agent-map.js";

describe("AltAgentMap", () => {
  it("computes shortest path after a forward walk", () => {
    const map = new AltAgentMap();
    map.recordWalk("a", ["b", "c", "d"], "next");
    expect(map.path("b", "d")).toEqual({ dir: "next", steps: 2 });
    expect(map.path("d", "b")).toEqual({ dir: "prev", steps: 2 });
  });

  it("merges a backward walk above a known suffix", () => {
    const map = new AltAgentMap();
    map.recordWalk("c", ["d", "e"], "next");
    // From c, prev visits b then a (toward top).
    map.recordWalk("c", ["b", "a"], "prev");
    expect(map.path("a", "e")).toEqual({ dir: "next", steps: 4 });
    expect(map.path("e", "b")).toEqual({ dir: "prev", steps: 3 });
  });
});
