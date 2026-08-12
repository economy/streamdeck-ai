/** Localhost HTML for linking the Cursor usage session cookie. */
export function authUsagePageHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Link Cursor usage</title>
  <style>
    :root {
      --bg: #12151a;
      --panel: #1c222b;
      --text: #e8eef5;
      --muted: #9aa7b5;
      --accent: #3dd6c6;
      --danger: #f07178;
      --ok: #7fd99a;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "IBM Plex Sans", "Segoe UI", sans-serif;
      color: var(--text);
      background:
        radial-gradient(900px 420px at 10% -10%, #243041 0%, transparent 55%),
        radial-gradient(700px 360px at 100% 0%, #1a2e2b 0%, transparent 50%),
        var(--bg);
      display: grid;
      place-items: center;
      padding: 2rem;
    }
    main {
      width: min(34rem, 100%);
      background: color-mix(in srgb, var(--panel) 92%, black);
      border: 1px solid #2c3644;
      border-radius: 18px;
      padding: 1.75rem;
      box-shadow: 0 24px 60px rgba(0,0,0,.35);
    }
    h1 {
      margin: 0 0 .35rem;
      font-size: 1.45rem;
      letter-spacing: -0.02em;
    }
    p { margin: 0 0 1rem; color: var(--muted); line-height: 1.45; }
    ol {
      margin: 0 0 1.25rem;
      padding-left: 1.2rem;
      color: var(--muted);
      line-height: 1.55;
    }
    ol strong { color: var(--text); }
    button, .secondary {
      appearance: none;
      border: 0;
      border-radius: 10px;
      padding: .85rem 1rem;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    button.primary {
      width: 100%;
      background: var(--accent);
      color: #06241f;
      margin-bottom: .75rem;
    }
    button.primary:disabled { opacity: .55; cursor: wait; }
    details {
      margin-top: .25rem;
      color: var(--muted);
    }
    summary { cursor: pointer; margin-bottom: .75rem; }
    textarea {
      width: 100%;
      min-height: 5.5rem;
      resize: vertical;
      border-radius: 10px;
      border: 1px solid #334155;
      background: #0f1318;
      color: var(--text);
      padding: .75rem;
      font: 0.9rem/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
      margin-bottom: .75rem;
    }
    #status {
      min-height: 1.4rem;
      margin-top: .85rem;
      font-size: .95rem;
    }
    #status.ok { color: var(--ok); }
    #status.err { color: var(--danger); }
    a { color: var(--accent); }
  </style>
</head>
<body>
  <main>
    <h1>Link Cursor usage</h1>
    <p>One-time setup for the Stream Deck usage dial. The token stays on disk until Cursor expires the session.</p>
    <ol>
      <li>A <a href="https://cursor.com/dashboard/usage" target="_blank" rel="noreferrer">Cursor usage</a> tab should already be open — stay logged in.</li>
      <li>DevTools → <strong>Application</strong> → <strong>Cookies</strong> → <code>https://cursor.com</code></li>
      <li>Copy the value of <strong>WorkosCursorSessionToken</strong></li>
      <li>Come back here and press the button (reads your clipboard)</li>
    </ol>
    <button class="primary" id="fromClipboard" type="button">Save token from clipboard</button>
    <details>
      <summary>Or paste manually</summary>
      <textarea id="token" placeholder="Paste WorkosCursorSessionToken value"></textarea>
      <button class="primary" id="fromPaste" type="button">Verify &amp; save</button>
    </details>
    <div id="status" role="status"></div>
  </main>
  <script>
    const status = document.getElementById("status");
    const tokenEl = document.getElementById("token");
    const clipboardBtn = document.getElementById("fromClipboard");
    const pasteBtn = document.getElementById("fromPaste");

    function setStatus(text, kind) {
      status.textContent = text;
      status.className = kind || "";
    }

    async function post(url, body) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body ? JSON.stringify(body) : "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Request failed");
      }
      return data;
    }

    async function run(fn, buttons) {
      for (const b of buttons) b.disabled = true;
      setStatus("Checking with Cursor…");
      try {
        const data = await fn();
        setStatus(
          "Linked. Usage dial will update on the next refresh (no bridge restart).",
          "ok",
        );
        if (data.label) {
          setStatus(
            "Linked as " + data.label +
              (data.percent != null ? " (" + data.percent + "%)" : "") +
              ". You can close this tab.",
            "ok",
          );
        }
      } catch (err) {
        setStatus(err.message || String(err), "err");
      } finally {
        for (const b of buttons) b.disabled = false;
      }
    }

    clipboardBtn.addEventListener("click", () =>
      run(() => post("/api/clipboard"), [clipboardBtn, pasteBtn]),
    );
    pasteBtn.addEventListener("click", () =>
      run(
        () => post("/api/save", { token: tokenEl.value }),
        [clipboardBtn, pasteBtn],
      ),
    );
  </script>
</body>
</html>`;
}
