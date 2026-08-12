/** Targeting for the Glass model-picker chip (footer button, not ⌘'). */

export type WindowBounds = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type NamedWindow = WindowBounds & { name: string };

/** Glass Agents window, else the first Cursor window. */
export function pickAgentsWindow<T extends { name: string }>(
  windows: T[],
): T | undefined {
  if (windows.length === 0) {
    return undefined;
  }
  return windows.find((w) => /agents/i.test(w.name)) ?? windows[0];
}

export type AxHit = {
  x: number;
  y: number;
  w?: number;
  h?: number;
  name: string;
  role: string;
  description?: string;
};

const SKIP_TOKENS = new Set(["cursor", "high", "fast", "max", "the", "and"]);
const BRAND =
  /^(grok|composer|claude|opus|gpt|gemini|sonnet|haiku|auto|codex)$/i;
const BUTTON_ROLES = new Set([
  "button",
  "pop up button",
  "combo box",
  "menu button",
  "group",
  "static text",
  "text",
]);

/** Agent list is the left rail — never click there (switches chats). */
const SIDEBAR_PX = 248;
/** Glass prompt `max-width: var(--composer-max-width, 840px); margin: 0 auto`. */
const COMPOSER_MAX_PX = 840;
/** Past the + add-context control, into the model chip. */
const CHIP_INSET_IN_COMPOSER_PX = 72;
const FOOTER_FROM_BOTTOM_PX = 64;
/** Chip lives in the composer footer — ignore transcript hits above this. */
const FOOTER_BAND_PX = 160;

/**
 * AX search strings for the closed model-picker trigger.
 * Tooltip title is "Select Model"; visible name is the live display label.
 */
export function modelPickerNeedles(liveLabel?: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string): void => {
    const token = raw.trim();
    if (token.length < 3) {
      return;
    }
    const key = token.toLowerCase();
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    out.push(token);
  };

  if (liveLabel) {
    const stripped = liveLabel.replace(/^Cursor\s+/i, "").trim();
    if (stripped.length >= 4) {
      add(stripped);
    }
    for (const tok of stripped.split(/\s+/)) {
      if (SKIP_TOKENS.has(tok.toLowerCase())) {
        continue;
      }
      if (BRAND.test(tok) || tok.length >= 5) {
        add(tok);
      }
    }
  }
  add("Select Model");
  return out;
}

/** Fallback click: left side of the centered composer footer. */
export function modelChipClickPoint(win: WindowBounds): { x: number; y: number } {
  const sidebar = win.w < 800 ? Math.round(win.w * 0.08) : SIDEBAR_PX;
  const chatLeft = win.x + sidebar;
  const chatW = Math.max(200, win.w - sidebar);
  const composerW = Math.min(COMPOSER_MAX_PX, chatW - 32);
  const composerLeft = chatLeft + (chatW - composerW) / 2;
  return {
    x: Math.round(composerLeft + CHIP_INSET_IN_COMPOSER_PX),
    y: Math.round(win.y + win.h - FOOTER_FROM_BOTTOM_PX),
  };
}

export function isModelPickerRole(role: string): boolean {
  return BUTTON_ROLES.has(role.trim().toLowerCase());
}

/**
 * Prefer the lowest named control in the composer footer. Sidebar hits switch agents.
 */
export function pickModelPickerHit(
  hits: AxHit[],
  win: WindowBounds,
): AxHit | undefined {
  const minX = win.x + Math.min(SIDEBAR_PX, Math.round(win.w * 0.18));
  const footerMinY = win.y + win.h - FOOTER_BAND_PX;
  const candidates = hits.filter(
    (h) =>
      isModelPickerRole(h.role) &&
      h.x >= minX &&
      h.y >= footerMinY &&
      h.name.length >= 3 &&
      h.name.length <= 80,
  );
  if (candidates.length === 0) {
    return undefined;
  }
  return candidates.reduce((best, h) => (h.y >= best.y ? h : best));
}

/** Queue-tray / named controls in the chat pane (not the agent list). */
export function pickNamedHit(
  hits: AxHit[],
  win: WindowBounds,
): AxHit | undefined {
  const minX = win.x + Math.min(SIDEBAR_PX, Math.round(win.w * 0.18));
  const inPane = hits.filter(
    (h) => h.x >= minX && h.name.length >= 3 && h.name.length <= 80,
  );
  if (inPane.length === 0) {
    return undefined;
  }
  const buttons = inPane.filter((h) => {
    const role = h.role.trim().toLowerCase();
    return role === "button" || role === "pop up button";
  });
  const pool = buttons.length > 0 ? buttons : inPane;
  return pool[0];
}

export const MULTITASK_NEEDLES = ["Start Multitasking", "Starting Multitask"];

export function hitMatchesNeedles(hit: AxHit, needles: string[]): boolean {
  const hay = `${hit.name} ${hit.description ?? ""}`.toLowerCase();
  return needles.some((n) => hay.includes(n.toLowerCase()));
}

export function clickCenter(hit: AxHit): { x: number; y: number } {
  return {
    x: Math.round(hit.x + (hit.w ?? 24) / 2),
    y: Math.round(hit.y + (hit.h ?? 16) / 2),
  };
}

export function parseAxDump(
  stdout: string,
): { win: WindowBounds; hits: AxHit[]; windows?: NamedWindow[] } | undefined {
  try {
    const data = JSON.parse(stdout) as {
      win?: WindowBounds;
      hits?: AxHit[];
      windows?: NamedWindow[];
    };
    if (!data.win || !Array.isArray(data.hits)) {
      return undefined;
    }
    return {
      win: data.win,
      hits: data.hits,
      ...(data.windows ? { windows: data.windows } : {}),
    };
  } catch {
    return undefined;
  }
}

export type PickerClick = {
  x: number;
  y: number;
  via: "ax" | "coords";
  name?: string;
};

/** AX hit in the chat pane, else composer-footer coordinates. */
export function resolveModelPickerClick(
  dump: { win: WindowBounds; hits: AxHit[] },
  needles: string[],
): PickerClick {
  const matched = dump.hits.filter((h) => hitMatchesNeedles(h, needles));
  const hit = pickModelPickerHit(matched, dump.win);
  if (hit) {
    return { ...clickCenter(hit), via: "ax", name: hit.name };
  }
  return { ...modelChipClickPoint(dump.win), via: "coords" };
}
