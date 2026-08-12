/**
 * Normalizes pasted dashboard cookie values into a bare session token.
 * Accepts raw token, `name=value`, or a Cookie header fragment.
 */
export function normalizeSessionToken(raw: string): string | undefined {
  let value = raw.trim();
  if (!value) {
    return undefined;
  }
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  const named = /(?:^|[;\s])WorkosCursorSessionToken=([^;]+)/i.exec(value);
  if (named?.[1]) {
    value = named[1].trim();
  } else if (value.toLowerCase().startsWith("workoscursorsessiontoken=")) {
    value = value.slice("workoscursorsessiontoken=".length).trim();
  }

  if (value.includes(";") && !value.includes("::")) {
    value = value.split(";")[0]?.trim() ?? value;
  }

  try {
    if (/%[0-9A-Fa-f]{2}/.test(value)) {
      value = decodeURIComponent(value);
    }
  } catch {
    // Keep the raw value if decoding fails.
  }

  value = value.trim();
  return value.length > 0 ? value : undefined;
}
