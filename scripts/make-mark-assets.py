#!/usr/bin/env python3
"""Draw this site's own mark and compose its assets. No game art is used.

The mark is an amber sunrise arc over a dark indigo field, with a
sound-note glyph centred above it — geometric, stylised, nothing from
the Roblox game art.

Outputs:
    public/mark.png           512x512 source for the favicon builder
    public/mark.svg           vector version for the header
    public/favicon.svg        same bytes as mark.svg (icon cache identity)
    public/icon-96.png        raster icon
    public/icon-192.png       raster icon
    public/apple-touch-icon.png
    public/media/og-card.png  1200x630 social / result card

Run from the repo root:
    python3 scripts/make-mark-assets.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
MEDIA = PUBLIC / "media"

# Colours: dark indigo field, amber sunrise arc, glowing glyph.
BASE = (18, 12, 38)      # near-black indigo field
RIM = (82, 72, 132)      # muted rim glow
GLOW = (252, 186, 56)    # amber sunrise glow
SCLERA = (255, 250, 236) # pale off-white for note
IRIS = (252, 186, 56)    # warm amber/iris
PUPIL = (18, 12, 38)     # matches field
MUTED = (100, 92, 132)  # muted text/grid
FOAM = (255, 255, 255)  # accent

FONT_CANDIDATES = [
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
     "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ("/System/Library/Fonts/Supplemental/Arial Bold.ttf",
     "/System/Library/Fonts/Supplemental/Arial.ttf"),
    ("/Library/Fonts/Arial Bold.ttf", "/Library/Fonts/Arial.ttf"),
]


def _fonts():
    for bold, reg in FONT_CANDIDATES:
        if Path(bold).exists() and Path(reg).exists():
            return bold, reg
    raise SystemExit("no usable TTF fonts found for OG card text")


FONT_BOLD, FONT_REG = _fonts()
CHECKED = "5 December 2026"


def _arc_path(cx: float, cy: float, r: float, start_angle: float, end_angle: float, steps: int = 64):
    """Generate a series of points for an arc from start_angle to end_angle."""
    points = []
    for i in range(steps + 1):
        a = math.radians(start_angle + (end_angle - start_angle) * i / steps)
        x = cx + r * math.cos(a)
        y = cy + r * math.sin(a)
        points.append((x, y))
    return points


def draw_mark(size: int) -> Image.Image:
    """Amber sunrise arc over dark indigo field, with a sound-note glyph."""
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # --- dark indigo field (rounded rectangle) ---
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BASE)

    # --- amber sunrise arc: a warm gradient arc in the upper-left ---
    cx, cy = s * 0.5, s * 0.5
    arc_r = s * 0.38
    # draw the arc as a filled sector: many triangles from centre
    # we'll use a polygon approximation with many spokes
    arc_start = 135   # pointing up-left
    arc_end   = 315   # going clockwise down-right, covering 180 degrees
    # build a fan of triangles from centre to the arc
    steps = 64
    for i in range(steps + 1):
        a1 = math.radians(arc_start + (arc_end - arc_start) * i / steps)
        a2 = math.radians(arc_start + (arc_end - arc_start) * (i + 1) / steps)
        # interpolate colour along the arc: amber at start, warm gold at middle, soft orange at end
        t = i / steps
        # warm colour ramp: (252,186,56) -> (255,165,0) -> (255,215,0)
        if t < 0.5:
            r = int(252 + 3 * (2 * t))
            g = int(186 - 186 * (2 * t))
            b = int(56 - 56 * (2 * t))
        else:
            t2 = (t - 0.5) * 2
            r = int(255 - t2 * 50)
            g = int(165 + t2 * 50)
            b = int(0 + t2 * 255)
        color = (r, g, b)
        # two triangles per step
        x1 = cx + arc_r * math.cos(a1)
        y1 = cy + arc_r * math.sin(a1)
        x2 = cx + arc_r * math.cos(a2)
        y2 = cy + arc_r * math.sin(a2)
        d.polygon([cx, cy, x1, y1, x2, y2], fill=color)

    # --- sound-note glyph: a simple stylised note ---
    # Note head: an ellipse at the centre
    note_head_r = s * 0.13
    d.ellipse([cx - note_head_r, cy - note_head_r * 1.5, cx + note_head_r, cy + note_head_r * 0.5], fill=IRIS)

    # Note stem: a rectangle below the head
    stem_w = s * 0.025
    stem_h = s * 0.35
    d.rectangle([cx - stem_w / 2, cy + note_head_r * 0.5, cx + stem_w / 2, cy + note_head_r * 0.5 + stem_h], fill=IRIS)

    # Note beam (cross-stroke)
    beam_w = s * 0.06
    beam_x1 = cx - beam_w / 2
    beam_x2 = cx + beam_w / 2
    beam_y = cy - note_head_r * 1.5 + note_head_r * 0.3
    d.rectangle([beam_x1, beam_y, beam_x2, beam_y + s * 0.015], fill=IRIS)

    # --- subtle rim outline ---
    d.rounded_rectangle(
        [int(s * 0.03), int(s * 0.03), s - 1 - int(s * 0.03), s - 1 - int(s * 0.03)],
        radius=int(s * 0.19),
        outline=RIM,
        width=max(2, int(s * 0.015)),
    )

    return img.resize((size, size), Image.Resampling.LANCZOS)


MARK_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Wake Up An Animal Guide">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0" stop-color="#f2c94c"/>
      <stop offset="1" stop-color="#120c26"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="#120c26"/>
  <path d="M32 5 A27 27 0 0 1 2 32 L2 32 Q 2 32 2 32" fill="none" stroke="#524884" stroke-width="1.2"/>
  <circle cx="32" cy="32" r="24" fill="#120c26"/>
  <ellipse cx="32" cy="32" rx="13" ry="18" fill="#f2c94c"/>
  <ellipse cx="32" cy="44" rx="2" ry="6" fill="#f2c94c"/>
  <line x1="32" y1="44" x2="32" y2="52" stroke="#f2c94c" stroke-width="2.5"/>
  <line x1="28" y1="46" x2="36" y2="46" stroke="#f2c94c" stroke-width="2.5"/>
</svg>
"""


def build_og() -> None:
    W, H = 1200, 630
    canvas = Image.new("RGB", (W, H), BASE)
    d = ImageDraw.Draw(canvas)

    # gradient background: dark indigo at top, slightly lighter at bottom
    for y in range(H):
        t = y / H
        d.line(
            [(0, y), (W, y)],
            fill=(
                int(BASE[0] + (30 - BASE[0]) * t),
                int(BASE[1] + (25 - BASE[1]) * t),
                int(BASE[2] + (70 - BASE[2]) * t),
            ),
        )

    # draw the mark in the upper-left area
    mark = draw_mark(232)
    canvas.paste(mark, (78, 92), mark)

    # OG card text
    bold = ImageFont.truetype(FONT_BOLD, 54)
    bold_small = ImageFont.truetype(FONT_BOLD, 34)
    reg = ImageFont.truetype(FONT_REG, 28)

    d.text((78, 360), "Wake Up An Animal Guide", font=bold, fill=FOAM)
    d.text((78, 430), "Codes • Passes • Badges • Animals", font=reg, fill=MUTED)
    d.text((78, 500), f"checked {CHECKED}", font=reg, fill=MUTED)
    d.text((W - 78, 96), "GUIDE", font=bold_small, fill=IRIS, anchor="ra")
    d.line([(78, 560), (W - 78, 560)], fill=RIM, width=2)
    MEDIA.mkdir(parents=True, exist_ok=True)
    canvas.save(MEDIA / "og-card.png", optimize=True)


def main() -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    master = draw_mark(512)
    master.save(PUBLIC / "mark.png", optimize=True)
    (PUBLIC / "mark.svg").write_text(MARK_SVG, encoding="utf-8")
    (PUBLIC / "favicon.svg").write_text(MARK_SVG, encoding="utf-8")
    draw_mark(96).save(PUBLIC / "icon-96.png", optimize=True)
    draw_mark(192).save(PUBLIC / "icon-192.png", optimize=True)
    draw_mark(180).save(PUBLIC / "apple-touch-icon.png", optimize=True)
    # generate a 192 variant of mark as well (the spec says mark-192 but we keep the set consistent)
    draw_mark(192).save(PUBLIC / "mark-192.png", optimize=True)
    build_og()
    print("wrote mark.png, mark.svg, favicon.svg, icons, media/og-card.png")


if __name__ == "__main__":
    main()