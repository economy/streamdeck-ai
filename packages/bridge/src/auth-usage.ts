#!/usr/bin/env node
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { authUsagePageHtml } from "./auth-usage-page.js";
import { UsageAuthLinker } from "./usage-auth-linker.js";

const execFileAsync = promisify(execFile);

const DEFAULT_PORT = 3211;
const DASHBOARD_URL = "https://cursor.com/dashboard/usage";

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(payload);
}

async function openUrl(url: string): Promise<void> {
  try {
    await execFileAsync("open", [url]);
  } catch (err) {
    console.warn("[streamdeck-ai] could not open browser:", err);
  }
}

async function main(): Promise<void> {
  const port = Number(process.env.STREAMDECK_AI_AUTH_PORT ?? DEFAULT_PORT);
  const linker = new UsageAuthLinker();

  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
      try {
        if (req.method === "GET" && url.pathname === "/") {
          res.writeHead(200, {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
          });
          res.end(authUsagePageHtml());
          return;
        }

        if (req.method === "POST" && url.pathname === "/api/clipboard") {
          const result = await linker.linkFromClipboard();
          sendJson(res, 200, result);
          return;
        }

        if (req.method === "POST" && url.pathname === "/api/save") {
          const raw = await readBody(req);
          let token = "";
          try {
            const parsed = JSON.parse(raw) as { token?: string };
            token = parsed.token ?? "";
          } catch {
            throw new Error("Invalid JSON body.");
          }
          const result = await linker.linkToken(token);
          sendJson(res, 200, result);
          return;
        }

        sendJson(res, 404, { error: "Not found" });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        sendJson(res, 400, { error: message });
      }
    })();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });

  const helperUrl = `http://127.0.0.1:${port}/`;
  console.log(`[streamdeck-ai] usage auth helper: ${helperUrl}`);
  console.log("[streamdeck-ai] opening browser…");
  await openUrl(DASHBOARD_URL);
  await openUrl(helperUrl);
  console.log(
    "[streamdeck-ai] copy WorkosCursorSessionToken, then click Save on the helper page.",
  );
  console.log("[streamdeck-ai] Ctrl+C when finished.");
}

main().catch((err: unknown) => {
  console.error("[streamdeck-ai] auth-usage failed:", err);
  process.exit(1);
});
