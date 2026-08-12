#!/usr/bin/env python3
"""Generate Stream Deck action icons for the Cursor AI plugin."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "com.freerun.streamdeck-ai.sdPlugin" / "imgs"

BG = (22, 24, 28, 255)
INK = (236, 239, 244, 255)

PALETTE = {
    "approve": (62, 207, 142),
    "skip": (232, 168, 56),
    "allowlist": (80, 160, 255),
    "ptt": (255, 120, 96),
    "focus": (72, 201, 214),
    "cancel": (240, 88, 88),
    "spawn": (120, 220, 140),
    "refresh": (100, 180, 255),
    "interrupt": (255, 140, 80),
    "new-agent": (160, 140, 255),
    "multitask": (90, 200, 170),
    "status": (140, 200, 255),
    "usage": (230, 180, 90),
    "model": (180, 160, 255),
    "plugin": (200, 210, 220),
    "category": (200, 210, 220),
}


def rounded_bg(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    pad = max(2, size // 18)
    radius = size // 5
    draw.rounded_rectangle(
        [pad, pad, size - pad - 1, size - pad - 1],
        radius=radius,
        fill=BG,
    )
    return img


def scale_xy(size: int, pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    return [(x * size, y * size) for x, y in pts]


def draw_approve(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 12)
    pts = scale_xy(
        size,
        [(0.28, 0.52), (0.44, 0.68), (0.74, 0.34)],
    )
    draw.line(pts, fill=color + (255,), width=w, joint="curve")
    # Caps
    for x, y in pts:
        draw.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=color + (255,))


def draw_skip(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 12)
    # Forward slash ban / skip: circle + diagonal
    m = size * 0.5
    r = size * 0.28
    draw.ellipse([m - r, m - r, m + r, m + r], outline=color + (255,), width=w)
    draw.line(
        [(m - r * 0.7, m + r * 0.7), (m + r * 0.7, m - r * 0.7)],
        fill=color + (255,),
        width=w,
    )


def draw_allowlist(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Shield
    shield = scale_xy(
        size,
        [
            (0.50, 0.18),
            (0.76, 0.28),
            (0.76, 0.52),
            (0.50, 0.82),
            (0.24, 0.52),
            (0.24, 0.28),
        ],
    )
    draw.polygon(shield, outline=color + (255,))
    # thicken outline by redrawing
    draw.line(shield + [shield[0]], fill=color + (255,), width=w, joint="curve")
    # small check
    check = scale_xy(size, [(0.38, 0.50), (0.47, 0.60), (0.64, 0.40)])
    draw.line(check, fill=color + (255,), width=max(2, w - 1), joint="curve")


def draw_ptt(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Mic capsule
    cx, cy = size * 0.5, size * 0.42
    rw, rh = size * 0.13, size * 0.20
    draw.rounded_rectangle(
        [cx - rw, cy - rh, cx + rw, cy + rh],
        radius=rw,
        fill=color + (255,),
    )
    # Arc yoke
    box = [size * 0.30, size * 0.38, size * 0.70, size * 0.72]
    draw.arc(box, start=0, end=180, fill=color + (255,), width=w)
    # Stem + base
    draw.line(
        [(cx, size * 0.72), (cx, size * 0.80)],
        fill=color + (255,),
        width=w,
    )
    draw.line(
        [(size * 0.38, size * 0.80), (size * 0.62, size * 0.80)],
        fill=color + (255,),
        width=w,
    )


def draw_focus(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Window frame
    draw.rounded_rectangle(
        [size * 0.22, size * 0.24, size * 0.78, size * 0.76],
        radius=size // 12,
        outline=color + (255,),
        width=w,
    )
    draw.line(
        [(size * 0.22, size * 0.38), (size * 0.78, size * 0.38)],
        fill=color + (255,),
        width=w,
    )
    # Three agent dots in title bar area sense - grid of nodes
    for i, x in enumerate([0.34, 0.50, 0.66]):
        y = 0.56
        r = size * 0.045
        px, py = size * x, size * y
        draw.ellipse([px - r, py - r, px + r, py + r], fill=color + (255,))
        if i < 2:
            draw.line(
                [(px + r, py), (size * [0.34, 0.50, 0.66][i + 1] - r, py)],
                fill=color + (180,),
                width=max(2, w - 1),
            )


def draw_cancel(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 12)
    # Stop square
    m = size * 0.5
    s = size * 0.22
    draw.rounded_rectangle(
        [m - s, m - s, m + s, m + s],
        radius=size // 18,
        fill=color + (255,),
    )
    # Outer ring
    r = size * 0.32
    draw.ellipse([m - r, m - r, m + r, m + r], outline=color + (255,), width=w)


def draw_spawn(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 12)
    # Branching plus / spawn node
    cx, cy = size * 0.5, size * 0.5
    draw.line([(cx, size * 0.22), (cx, size * 0.78)], fill=color + (255,), width=w)
    draw.line([(size * 0.22, cy), (size * 0.78, cy)], fill=color + (255,), width=w)
    for x, y in [
        (0.50, 0.22),
        (0.50, 0.78),
        (0.22, 0.50),
        (0.78, 0.50),
    ]:
        r = size * 0.06
        px, py = size * x, size * y
        draw.ellipse([px - r, py - r, px + r, py + r], fill=color + (255,))
    # Center hub
    r = size * 0.09
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (255,))


def draw_refresh(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 13)
    m = size * 0.5
    r = size * 0.26
    # Two arcs with arrowheads
    draw.arc(
        [m - r, m - r, m + r, m + r],
        start=40,
        end=220,
        fill=color + (255,),
        width=w,
    )
    draw.arc(
        [m - r, m - r, m + r, m + r],
        start=220,
        end=400,
        fill=color + (255,),
        width=w,
    )
    # Arrow tips
    tip1 = (m + r * math.cos(math.radians(40)), m - r * math.sin(math.radians(40)))
    tip2 = (m + r * math.cos(math.radians(220)), m - r * math.sin(math.radians(220)))
    for tip, ang in [(tip1, 40), (tip2, 220)]:
        a = math.radians(ang)
        left = (
            tip[0] - size * 0.08 * math.cos(a - 0.9),
            tip[1] + size * 0.08 * math.sin(a - 0.9),
        )
        right = (
            tip[0] - size * 0.08 * math.cos(a + 0.9),
            tip[1] + size * 0.08 * math.sin(a + 0.9),
        )
        draw.polygon([tip, left, right], fill=color + (255,))


def draw_interrupt(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 12)
    # Stop square + forward bolt (interrupt / cut in)
    s = size * 0.22
    cx, cy = size * 0.38, size * 0.5
    draw.rounded_rectangle(
        [cx - s, cy - s, cx + s * 0.7, cy + s],
        radius=s * 0.2,
        fill=color + (255,),
    )
    bolt = scale_xy(
        size,
        [(0.52, 0.28), (0.70, 0.28), (0.58, 0.48), (0.78, 0.48), (0.50, 0.78), (0.58, 0.52), (0.42, 0.52)],
    )
    draw.polygon(bolt, fill=color + (255,))


def draw_new_agent(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 12)
    # Chat bubble + plus
    bubble = [size * 0.18, size * 0.22, size * 0.72, size * 0.62]
    draw.rounded_rectangle(bubble, radius=size * 0.08, outline=color + (255,), width=w)
    tip = scale_xy(size, [(0.32, 0.60), (0.28, 0.78), (0.48, 0.62)])
    draw.polygon(tip, fill=color + (255,))
    # Plus
    cx, cy = size * 0.78, size * 0.72
    arm = size * 0.12
    draw.line([(cx - arm, cy), (cx + arm, cy)], fill=color + (255,), width=w)
    draw.line([(cx, cy - arm), (cx, cy + arm)], fill=color + (255,), width=w)


def draw_multitask(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Two parallel panes (run queued tasks side by side)
    for x0 in (0.22, 0.54):
        draw.rounded_rectangle(
            [size * x0, size * 0.26, size * (x0 + 0.24), size * 0.74],
            radius=size * 0.04,
            outline=color + (255,),
            width=w,
        )
        # Play chevron in each pane
        cx = size * (x0 + 0.11)
        cy = size * 0.5
        chev = [
            (cx - size * 0.04, cy - size * 0.08),
            (cx + size * 0.07, cy),
            (cx - size * 0.04, cy + size * 0.08),
        ]
        draw.polygon(chev, fill=color + (255,))


def draw_status(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    # Three status bars of different heights
    bars = [(0.28, 0.55), (0.50, 0.35), (0.72, 0.45)]
    bw = size * 0.12
    base = size * 0.78
    for x, top in bars:
        left = size * x - bw / 2
        draw.rounded_rectangle(
            [left, size * top, left + bw, base],
            radius=bw / 2,
            fill=color + (255,),
        )


def draw_model(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Stacked chips suggesting model tiers
    for i, (y, width) in enumerate([(0.28, 0.55), (0.48, 0.70), (0.68, 0.45)]):
        left = size * (0.5 - width / 2)
        top = size * y
        h = size * 0.12
        draw.rounded_rectangle(
            [left, top, left + size * width, top + h],
            radius=h / 2,
            fill=color + (255 if i == 1 else 180,),
        )


def draw_usage(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Gauge arc
    box = [size * 0.18, size * 0.28, size * 0.82, size * 0.92]
    draw.arc(box, start=200, end=340, fill=(70, 74, 82, 255), width=w + 2)
    draw.arc(box, start=200, end=300, fill=color + (255,), width=w + 2)
    # Needle
    cx, cy = size * 0.5, size * 0.62
    ang = math.radians(300)
    ex = cx + size * 0.22 * math.cos(ang)
    ey = cy - size * 0.22 * math.sin(ang)
    draw.line([(cx, cy), (ex, ey)], fill=color + (255,), width=w)
    r = size * 0.045
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (255,))


def draw_plugin(draw: ImageDraw.ImageDraw, size: int, color: tuple[int, int, int]) -> None:
    w = max(3, size // 14)
    # Stylized cursor caret + deck grid hint
    caret = scale_xy(size, [(0.30, 0.22), (0.30, 0.72), (0.48, 0.58), (0.62, 0.78), (0.70, 0.72), (0.54, 0.52), (0.72, 0.52)])
    draw.polygon(caret, fill=color + (255,))
    # Mini 2x2 pads
    for ix, iy in [(0, 0), (1, 0), (0, 1), (1, 1)]:
        x0 = size * (0.62 + ix * 0.12)
        y0 = size * (0.22 + iy * 0.12)
        s = size * 0.08
        draw.rounded_rectangle([x0, y0, x0 + s, y0 + s], radius=s / 3, fill=color + (200,))


DRAWERS = {
    "action-approve": draw_approve,
    "action-skip": draw_skip,
    "action-allowlist": draw_allowlist,
    "action-ptt": draw_ptt,
    "action-focus": draw_focus,
    "action-cancel": draw_cancel,
    "action-spawn": draw_spawn,
    "action-refresh": draw_refresh,
    "action-interrupt": draw_interrupt,
    "action-new-agent": draw_new_agent,
    "action-multitask": draw_multitask,
    "action-status": draw_status,
    "action-usage": draw_usage,
    "action-model": draw_model,
    "plugin-icon": draw_plugin,
    "category-icon": draw_plugin,
}

COLOR_FOR = {
    "action-approve": PALETTE["approve"],
    "action-skip": PALETTE["skip"],
    "action-allowlist": PALETTE["allowlist"],
    "action-ptt": PALETTE["ptt"],
    "action-focus": PALETTE["focus"],
    "action-cancel": PALETTE["cancel"],
    "action-spawn": PALETTE["spawn"],
    "action-refresh": PALETTE["refresh"],
    "action-interrupt": PALETTE["interrupt"],
    "action-new-agent": PALETTE["new-agent"],
    "action-multitask": PALETTE["multitask"],
    "action-status": PALETTE["status"],
    "action-usage": PALETTE["usage"],
    "action-model": PALETTE["model"],
    "plugin-icon": PALETTE["plugin"],
    "category-icon": PALETTE["category"],
}


def render(name: str, size: int) -> Image.Image:
    img = rounded_bg(size)
    # Draw on oversized then downsample for smoother strokes
    scale = 4
    hi = Image.new("RGBA", (size * scale, size * scale), (0, 0, 0, 0))
    hi_bg = rounded_bg(size * scale)
    hi.paste(hi_bg, (0, 0), hi_bg)
    draw = ImageDraw.Draw(hi)
    DRAWERS[name](draw, size * scale, COLOR_FOR[name])
    return hi.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    for name in DRAWERS:
        for size, suffix in ((72, ""), (144, "@2x")):
            out = ROOT / f"{name}{suffix}.png"
            render(name, size).save(out, format="PNG")
            print(f"wrote {out.relative_to(ROOT.parent)}")


if __name__ == "__main__":
    main()
