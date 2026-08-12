import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  decodeJwtPayload,
  readCursorSessionToken,
  sessionTokenFromAccessJwt,
} from "./cursor-local-session.js";

function fakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
    "base64url",
  );
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

describe("cursor-local-session", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("decodes JWT payload claims", () => {
    const jwt = fakeJwt({ sub: "auth0|user_01TEST", type: "session" });
    expect(decodeJwtPayload(jwt).sub).toBe("auth0|user_01TEST");
  });

  it("builds Workos session cookie from access JWT", () => {
    const jwt = fakeJwt({ sub: "auth0|user_01TEST" });
    expect(sessionTokenFromAccessJwt(jwt)).toBe(`auth0|user_01TEST::${jwt}`);
    expect(sessionTokenFromAccessJwt(JSON.stringify(jwt))).toBe(
      `auth0|user_01TEST::${jwt}`,
    );
  });

  it("reads access token from a Cursor-shaped state DB", () => {
    const dir = mkdtempSync(join(tmpdir(), "streamdeck-ai-"));
    dirs.push(dir);
    const dbPath = join(dir, "state.vscdb");
    const jwt = fakeJwt({ sub: "github|user_01ABC" });
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE ItemTable (key TEXT, value BLOB)");
    db.prepare("INSERT INTO ItemTable (key, value) VALUES (?, ?)").run(
      "cursorAuth/accessToken",
      JSON.stringify(jwt),
    );
    db.close();

    expect(readCursorSessionToken(dbPath)).toBe(`github|user_01ABC::${jwt}`);
  });

  it("returns undefined when DB or key is missing", () => {
    expect(readCursorSessionToken("/no/such/state.vscdb")).toBeUndefined();
    const dir = mkdtempSync(join(tmpdir(), "streamdeck-ai-"));
    dirs.push(dir);
    const dbPath = join(dir, "empty.vscdb");
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE ItemTable (key TEXT, value BLOB)");
    db.close();
    expect(readCursorSessionToken(dbPath)).toBeUndefined();
  });
});
