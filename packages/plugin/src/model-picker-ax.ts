/**
 * JXA helpers for Cursor's Agents window.
 * Electron hides the web AX tree until AXManualAccessibility is on.
 * Do not request "entire contents" (hangs).
 */
const SHARED_AX = `
function enableAx(proc) {
  const names = ["AXManualAccessibility", "AXEnhancedUserInterface"];
  for (let i = 0; i < names.length; i++) {
    try { proc.attributes.byName(names[i]).value = true; } catch (e) {}
  }
}
function roleOf(el) {
  try { return String(el.role() || "").toLowerCase(); } catch (e) { return ""; }
}
function kidsOf(el) {
  let kids = [];
  try { kids = el.uiElements(); } catch (e) { return []; }
  const arr = [];
  const cap = Math.min(kids.length, 48);
  for (let i = 0; i < cap; i++) arr.push(kids[i]);
  arr.sort(function (a, b) {
    function score(r) {
      if (r.indexOf("web") >= 0 || r.indexOf("html") >= 0) return 0;
      if (r === "group" || r === "scroll area") return 1;
      return 2;
    }
    return score(roleOf(a)) - score(roleOf(b));
  });
  return arr;
}
function listWindows(proc) {
  const wins = proc.windows();
  const listed = [];
  for (let i = 0; i < wins.length; i++) {
    let n = "";
    try { n = String(wins[i].name() || ""); } catch (e) {}
    let p = [0, 0], s = [0, 0];
    try { p = wins[i].position(); } catch (e) {}
    try { s = wins[i].size(); } catch (e) {}
    listed.push({ name: n, x: p[0], y: p[1], w: s[0], h: s[1], el: wins[i] });
  }
  return listed;
}
function pickAgents(listed) {
  for (let i = 0; i < listed.length; i++) {
    if (/agents/i.test(listed[i].name)) return listed[i];
  }
  return listed[0];
}
function walkNamed(el, hits, deadline, budget, depth) {
  if (Date.now() > deadline || budget.n > 500 || depth > 16) return;
  budget.n++;
  let name = "", desc = "", role = roleOf(el);
  try { name = String(el.name() || ""); } catch (e) {}
  try { desc = String(el.description() || ""); } catch (e) {}
  if (name.length >= 3 && name.length <= 80) {
    let p = [0, 0], s = [0, 0];
    try { p = el.position(); } catch (e) {}
    try { s = el.size(); } catch (e) {}
    hits.push({
      x: p[0], y: p[1], w: s[0], h: s[1],
      name: name, role: role, description: desc, el: el
    });
  }
  const kids = kidsOf(el);
  for (let i = 0; i < kids.length; i++) walkNamed(kids[i], hits, deadline, budget, depth + 1);
}
function publicWindows(listed) {
  return listed.map(function (w) {
    return { name: w.name, x: w.x, y: w.y, w: w.w, h: w.h };
  });
}
`;

/** Raise the Glass Agents window. No clicks — Select Model is ⌘'. */
export const RAISE_AGENTS_JXA = `
${SHARED_AX}
function run() {
  const se = Application("System Events");
  const procs = se.processes.whose({ name: "Cursor" });
  if (procs.length === 0) return JSON.stringify({ error: "no-proc" });
  const proc = procs[0];
  enableAx(proc);
  proc.frontmost = true;
  const listed = listWindows(proc);
  if (listed.length === 0) return JSON.stringify({ error: "no-win" });
  const chosen = pickAgents(listed);
  try { chosen.el.actions.byName("AXRaise").perform(); } catch (e) {}
  return JSON.stringify({
    name: chosen.name,
    win: { x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h },
    windows: publicWindows(listed)
  });
}
`;

export const LIST_CURSOR_BUTTONS_JXA = `
${SHARED_AX}
function run() {
  const se = Application("System Events");
  const procs = se.processes.whose({ name: "Cursor" });
  if (procs.length === 0) return JSON.stringify({ error: "no-proc" });
  const proc = procs[0];
  enableAx(proc);
  proc.frontmost = true;
  const listed = listWindows(proc);
  if (listed.length === 0) return JSON.stringify({ error: "no-win" });
  const chosen = pickAgents(listed);
  try { chosen.el.actions.byName("AXRaise").perform(); } catch (e) {}
  const hits = [];
  const budget = { n: 0 };
  walkNamed(chosen.el, hits, Date.now() + 1400, budget, 0);
  const stripped = hits.map(function (h) {
    return { x: h.x, y: h.y, w: h.w, h: h.h, name: h.name, role: h.role, description: h.description };
  });
  return JSON.stringify({
    win: { x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h },
    windows: publicWindows(listed),
    hits: stripped,
    scanned: budget.n
  });
}
`;

/** Glass Help → Command Palette. Runs `openPalette` without ⌘K chord fights. */
export const OPEN_PALETTE_MENU_AS = `
tell application "System Events"
  tell process "Cursor"
    set frontmost to true
    click menu item "Command Palette" of menu "Help" of menu bar 1
  end tell
end tell
`;

export const HID_CLICK_JXA = `
function run(argv) {
  const x = Number(argv[0]);
  const y = Number(argv[1]);
  if (!isFinite(x) || !isFinite(y)) return "bad-args";
  ObjC.import("CoreGraphics");
  const src = $.CGEventSourceCreate(1);
  const pt = $.CGPointMake(x, y);
  $.CGEventPost(0, $.CGEventCreateMouseEvent(src, 5, pt, 0));
  $.CGEventPost(0, $.CGEventCreateMouseEvent(src, 1, pt, 0));
  $.CGEventPost(0, $.CGEventCreateMouseEvent(src, 2, pt, 0));
  return "ok";
}
`;
