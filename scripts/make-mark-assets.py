#!/usr/bin/env python3
"""Generate the original Anime Pixel Legends Guide mark and icons.

Design (spec §4): geometric gold pixel-star crest with a cyan bolt notch on a
dark indigo field. No game art, no anime figure. Derived outputs must be
regenerated from this mark (never copied from a sibling site).
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
MEDIA = PUB / "media"

INDIGO = (26, 27, 58, 255)
INDIGO_DEEP = (16, 18, 42, 255)
INDIGO_MID = (36, 40, 82, 255)
GOLD = (244, 197, 66, 255)
GOLD_LIGHT = (255, 228, 130, 255)
GOLD_DARK = (196, 138, 24, 255)
CYAN = (74, 224, 215, 255)
CYAN_DARK = (28, 150, 160, 255)
WHITE = (245, 245, 250, 255)


def star_points(cx, cy, outer, inner, points=5, rotation=-math.pi / 2):
    pts = []
    step = math.pi / points
    for i in range(points * 2):
        r = outer if i % 2 == 0 else inner
        a = rotation + i * step
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def draw_mark(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), INDIGO_DEEP)
    d = ImageDraw.Draw(img)
    # background field
    pad = size * 0.06
    d.rounded_rectangle([pad, pad, size - pad, size - pad], radius=size * 0.16, fill=INDIGO)
    # subtle inner frame
    inset = size * 0.12
    d.rounded_rectangle([inset, inset, size - inset, size - inset], radius=size * 0.1, outline=INDIGO_MID, width=max(1, size // 48))
    # pixel grid hint (crest pixels) behind star
    cell = size / 16
    for gy in range(3, 13):
        for gx in range(3, 13):
            if (gx + gy) % 2 == 0:
                x0 = gx * cell
                y0 = gy * cell
                d.rectangle([x0, y0, x0 + cell - 1, y0 + cell - 1], fill=(40, 44, 90, 255))

    cx = cy = size / 2
    outer = size * 0.30
    inner = size * 0.145
    pts = star_points(cx, cy - size * 0.01, outer, inner, 5)

    # star shadow
    shadow = [(x + size * 0.012, y + size * 0.018) for x, y in pts]
    d.polygon(shadow, fill=(10, 10, 24, 180))

    # star body (gold)
    d.polygon(pts, fill=GOLD)
    # inner highlight star
    inner_pts = star_points(cx, cy - size * 0.01, outer * 0.72, inner * 0.78, 5)
    d.polygon(inner_pts, fill=GOLD_LIGHT)
    # core
    core_pts = star_points(cx, cy - size * 0.01, outer * 0.38, inner * 0.55, 5)
    d.polygon(core_pts, fill=GOLD)

    # pixel-step edge accent on lower-right of star (gives pixel feel)
    step = size * 0.028
    bx = cx + size * 0.10
    by = cy + size * 0.05
    for i in range(4):
        x0 = bx + i * step
        y0 = by + i * step
        d.rectangle([x0, y0, x0 + step * 0.9, y0 + step * 0.9], fill=GOLD_DARK)

    # cyan bolt notch cutting the star (top-right notch)
    bolt = [
        (cx + size * 0.10, cy - size * 0.28),
        (cx + size * 0.20, cy - size * 0.12),
        (cx + size * 0.13, cy - size * 0.10),
        (cx + size * 0.22, cy + size * 0.06),
        (cx + size * 0.10, cy - size * 0.02),
        (cx + size * 0.15, cy - size * 0.06),
    ]
    # bolt outline/shadow
    bolt_shadow = [(x + size * 0.008, y + size * 0.008) for x, y in bolt]
    d.polygon(bolt_shadow, fill=(8, 40, 50, 200))
    d.polygon(bolt, fill=CYAN)
    # bolt highlight
    bolt_hi = [
        (cx + size * 0.115, cy - size * 0.24),
        (cx + size * 0.175, cy - size * 0.13),
        (cx + size * 0.135, cy - size * 0.11),
        (cx + size * 0.17, cy - size * 0.04),
        (cx + size * 0.125, cy - size * 0.07),
        (cx + size * 0.145, cy - size * 0.09),
    ]
    d.polygon(bolt_hi, fill=(180, 255, 250, 255))

    # small pixel sparkles
    for (sx, sy, sc) in [
        (cx - size * 0.30, cy - size * 0.26, GOLD_LIGHT),
        (cx + size * 0.30, cy + size * 0.24, CYAN),
        (cx - size * 0.28, cy + size * 0.28, GOLD),
    ]:
        s = size * 0.018
        d.rectangle([sx - s, sy - s, sx + s, sy + s], fill=sc)

    return img


def make_favicon_svg(size: int = 64) -> str:
    # Geometric SVG version of the same mark (crisp at any size).
    cx = cy = size / 2
    outer = size * 0.30
    inner = size * 0.145
    def pts_str(pts):
        return " ".join(f"{x:.2f},{y:.2f}" for x, y in pts)
    star = star_points(cx, cy - size * 0.01, outer, inner, 5)
    star_hi = star_points(cx, cy - size * 0.01, outer * 0.72, inner * 0.78, 5)
    star_core = star_points(cx, cy - size * 0.01, outer * 0.38, inner * 0.55, 5)
    bolt = [
        (cx + size * 0.10, cy - size * 0.28),
        (cx + size * 0.20, cy - size * 0.12),
        (cx + size * 0.13, cy - size * 0.10),
        (cx + size * 0.22, cy + size * 0.06),
        (cx + size * 0.10, cy - size * 0.02),
        (cx + size * 0.15, cy - size * 0.06),
    ]
    # pixel grid blocks
    cell = size / 16
    blocks = []
    for gy in range(3, 13):
        for gx in range(3, 13):
            if (gx + gy) % 2 == 0:
                x0 = gx * cell
                y0 = gy * cell
                blocks.append(f'<rect x="{x0:.2f}" y="{y0:.2f}" width="{cell-1:.2f}" height="{cell-1:.2f}" fill="#282C5A"/>')
    grid = "\n  ".join(blocks)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" role="img" aria-label="Anime Pixel Legends Guide">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stop-color="#242852"/>
      <stop offset="100%" stop-color="#10122A"/>
    </linearGradient>
  </defs>
  <rect x="3.84" y="3.84" width="56.32" height="56.32" rx="10.24" fill="url(#bg)"/>
  <rect x="7.68" y="7.68" width="48.64" height="48.64" rx="6.4" fill="none" stroke="#2A2E5A" stroke-width="1.2"/>
  {grid}
  <polygon points="{pts_str([(x+0.77,y+1.15) for x,y in star])}" fill="#0A0A18" opacity="0.7"/>
  <polygon points="{pts_str(star)}" fill="#F4C542"/>
  <polygon points="{pts_str(star_hi)}" fill="#FFE482"/>
  <polygon points="{pts_str(star_core)}" fill="#F4C542"/>
  <polygon points="{pts_str([(x+0.5,y+0.5) for x,y in bolt])}" fill="#082830" opacity="0.8"/>
  <polygon points="{pts_str(bolt)}" fill="#4AE0D7"/>
  <rect x="{cx- size*0.30 - size*0.018:.2f}" y="{cy-size*0.26-size*0.018:.2f}" width="{size*0.036:.2f}" height="{size*0.036:.2f}" fill="#FFE482"/>
  <rect x="{cx+ size*0.30 - size*0.018:.2f}" y="{cy+size*0.24-size*0.018:.2f}" width="{size*0.036:.2f}" height="{size*0.036:.2f}" fill="#4AE0D7"/>
  <rect x="{cx- size*0.28 - size*0.018:.2f}" y="{cy+size*0.28-size*0.018:.2f}" width="{size*0.036:.2f}" height="{size*0.036:.2f}" fill="#F4C542"/>
</svg>
'''


def load_font(size: int):
    for name in ["Arial.ttf", "Helvetica.ttc", "DejaVuSans.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc"]:
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            continue
    return ImageFont.load_default()


def make_og() -> Image.Image:
    w, h = 1200, 630
    img = Image.new("RGBA", (w, h), INDIGO_DEEP)
    d = ImageDraw.Draw(img)
    # background gradient-ish bands
    for i in range(h):
        t = i / h
        r = int(16 + (26 - 16) * (1 - t))
        g = int(18 + (30 - 18) * (1 - t))
        b = int(42 + (72 - 42) * (1 - t))
        d.line([(0, i), (w, i)], fill=(r, g, b, 255))
    # subtle pixel blocks
    cell = 30
    for gy in range(0, h // cell + 1):
        for gx in range(0, w // cell + 1):
            if (gx * 7 + gy * 13) % 11 == 0:
                x0, y0 = gx * cell, gy * cell
                d.rectangle([x0, y0, x0 + cell - 2, y0 + cell - 2], fill=(46, 52, 100, 90))
    # accent glow
    for radius, alpha in [(260, 28), (180, 40), (120, 55)]:
        d.ellipse([760 - radius, 315 - radius, 760 + radius, 315 + radius], fill=(74, 224, 215, alpha))

    # place mark on right
    mark = draw_mark(420)
    img.alpha_composite(mark, (700, 105))

    # text
    font_title = load_font(74)
    font_sub = load_font(34)
    font_small = load_font(24)
    d = ImageDraw.Draw(img)
    # gold accent line
    d.rectangle([80, 180, 140, 186], fill=GOLD)
    d.rectangle([148, 180, 208, 186], fill=CYAN)

    d.text((80, 210), "Anime Pixel", font=font_title, fill=WHITE)
    d.text((80, 295), "Legends Guide", font=font_title, fill=GOLD)
    d.text((80, 400), "Codes · Game Passes · Heroes · Modes", font=font_sub, fill=(180, 210, 225, 255))
    d.text((80, 470), "Independent fan guide for the Roblox game by FairsGames", font=font_small, fill=(130, 160, 185, 255))

    # top-left small crest
    small = draw_mark(72)
    img.alpha_composite(small, (80, 90))
    d = ImageDraw.Draw(img)
    d.text((164, 108), "ANIME PIXEL LEGENDS GUIDE", font=font_small, fill=(140, 170, 200, 255))

    return img.convert("RGB")


def main():
    PUB.mkdir(parents=True, exist_ok=True)
    MEDIA.mkdir(parents=True, exist_ok=True)

    mark = draw_mark(512)
    mark.save(PUB / "mark.png")

    svg = make_favicon_svg(64)
    (PUB / "favicon.svg").write_text(svg, encoding="utf-8")
    (PUB / "mark.svg").write_text(svg, encoding="utf-8")

    # icons
    mark.resize((96, 96), Image.LANCZOS).save(PUB / "icon-96.png")
    mark.resize((192, 192), Image.LANCZOS).save(PUB / "icon-192.png")
    mark.resize((180, 180), Image.LANCZOS).save(PUB / "apple-touch-icon.png")

    # favicon.ico multi-size
    ico_sizes = [(16, 16), (32, 32), (48, 48)]
    mark.save(PUB / "favicon.ico", format="ICO", sizes=ico_sizes)

    og = make_og()
    og.save(MEDIA / "og-card.png", format="PNG")

    print("generated mark/icon/og assets")


if __name__ == "__main__":
    main()
