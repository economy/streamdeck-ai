import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const ACCESS_TOKEN_KEY = "cursorAuth/accessToken";

export type JwtClaims = {
  sub?: string;
  type?: string;
  exp?: number;
};

/**
 * Default path to Cursor's global state DB (macOS / Linux / Windows).
 */
export function defaultCursorStateDbPath(): string {
  if (process.platform === "darwin") {
    return join(
      homedir(),
      "Library/Application Support/Cursor/User/globalStorage/state.vscdb",
    );
  }
  if (process.platform === "win32") {
    const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
    return join(appData, "Cursor", "User", "globalStorage", "state.vscdb");
  }
  return join(homedir(), ".config", "Cursor", "User", "globalStorage", "state.vscdb");
}

/** Decode the middle segment of a JWT without verifying the signature. */
export function decodeJwtPayload(jwt: string): JwtClaims {
  const parts = jwt.split(".");
  if (parts.length < 2 || !parts[1]) {
    throw new Error("Not a JWT");
  }
  const padded = parts[1] + "=".repeat((4 - (parts[1].length % 4)) % 4);
  const json = Buffer.from(
    padded.replace(/-/g, "+").replace(/_/g, "/"),
    "base64",
  ).toString("utf8");
  return JSON.parse(json) as JwtClaims;
}

/**
 * Builds `WorkosCursorSessionToken` value (`sub::accessToken`) from a JWT.
 */
export function sessionTokenFromAccessJwt(accessToken: string): string {
  const token = stripJsonString(accessToken).trim();
  if (!token) {
    throw new Error("Empty Cursor access token");
  }
  const claims = decodeJwtPayload(token);
  if (!claims.sub) {
    throw new Error("Cursor access token missing sub claim");
  }
  return `${claims.sub}::${token}`;
}

/**
 * Reads Cursor IDE's stored access token and returns a dashboard session cookie value.
 * Returns undefined if Cursor is not logged in or the DB is unavailable.
 */
export function readCursorSessionToken(
  dbPath: string = defaultCursorStateDbPath(),
): string | undefined {
  if (!existsSync(dbPath)) {
    return undefined;
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const row = db
      .prepare("SELECT value FROM ItemTable WHERE key = ?")
      .get(ACCESS_TOKEN_KEY) as { value?: unknown } | undefined;
    const raw = row?.value;
    if (raw == null) {
      return undefined;
    }
    const access =
      typeof raw === "string"
        ? raw
        : Buffer.isBuffer(raw)
          ? raw.toString("utf8")
          : String(raw);
    return sessionTokenFromAccessJwt(access);
  } catch (err) {
    console.error(
      "[streamdeck-ai] failed to read Cursor local session:",
      err instanceof Error ? err.message : err,
    );
    return undefined;
  } finally {
    db?.close();
  }
}

function stripJsonString(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    try {
      return JSON.parse(trimmed) as string;
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}
