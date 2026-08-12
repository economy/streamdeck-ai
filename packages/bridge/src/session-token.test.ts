import { describe, expect, it } from "vitest";

import { normalizeSessionToken } from "./session-token.js";

describe("normalizeSessionToken", () => {
  it("returns undefined for empty input", () => {
    expect(normalizeSessionToken("")).toBeUndefined();
    expect(normalizeSessionToken("   ")).toBeUndefined();
  });

  it("keeps a bare token", () => {
    expect(normalizeSessionToken("user::eyJhbGciOi")).toBe("user::eyJhbGciOi");
  });

  it("strips quotes and name=value wrappers", () => {
    expect(normalizeSessionToken('"abc::tok"')).toBe("abc::tok");
    expect(normalizeSessionToken("WorkosCursorSessionToken=abc::tok")).toBe(
      "abc::tok",
    );
    expect(
      normalizeSessionToken(
        "foo=1; WorkosCursorSessionToken=abc::tok; other=2",
      ),
    ).toBe("abc::tok");
  });

  it("url-decodes percent-encoded tokens", () => {
    expect(normalizeSessionToken("user%3A%3AeyJ")).toBe("user::eyJ");
  });
});
