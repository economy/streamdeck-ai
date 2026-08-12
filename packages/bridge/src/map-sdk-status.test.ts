import { describe, expect, it } from "vitest";

import { mapSdkStatus } from "./agent-registry.js";

describe("mapSdkStatus", () => {
  it("maps known SDK statuses", () => {
    expect(mapSdkStatus("running")).toBe("running");
    expect(mapSdkStatus("finished")).toBe("done");
    expect(mapSdkStatus("awaiting_input")).toBe("waiting");
    expect(mapSdkStatus("cancelled")).toBe("error");
    expect(mapSdkStatus("error")).toBe("error");
  });

  it("defaults unknown statuses to running", () => {
    expect(mapSdkStatus("thinking")).toBe("running");
  });
});
