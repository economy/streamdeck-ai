import type { WillAppearEvent } from "@elgato/streamdeck";

/** Shared Stream Deck+ dial LCD feedback keys (200×100). */
export type DialFeedback = {
  role: string;
  meta: string;
  value: string;
  hint: string;
  /** 0–100; omit on layouts without a bar. */
  bar?: number;
};

export async function useDialLayout(
  ev: WillAppearEvent,
  layout: string,
): Promise<void> {
  if (!ev.action.isDial()) {
    return;
  }
  try {
    await ev.action.setFeedbackLayout(layout);
  } catch {
    // Built-in fallback if custom layout fails to load.
  }
}

export async function setDialFeedback(
  ev: WillAppearEvent,
  feedback: DialFeedback,
): Promise<void> {
  if (!ev.action.isDial()) {
    return;
  }
  const payload: Record<string, string | number> = {
    role: feedback.role,
    meta: feedback.meta,
    value: feedback.value,
    hint: feedback.hint,
  };
  if (feedback.bar != null) {
    payload.bar = feedback.bar;
  }
  await ev.action.setFeedback(payload);
}

export function truncate(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) {
    return t;
  }
  return `${t.slice(0, Math.max(1, max - 1))}…`;
}
