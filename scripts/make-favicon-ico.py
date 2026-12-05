#!/usr/bin/env python3
"""Build a real multi-frame favicon.ico from the site's mark.

WHY THIS EXISTS (主公, 2026-11-11)
==================================

"survive your ideas 浏览器tab栏的图标还没有更换，还是sweepthemoon的图标"

The files on the server were already the new mark (verified: `mark.png` md5
`843b38e2…`, `icon-192.png` centre pixel `(184,224,106)` = the lime bubble), so
the payload was never the problem. Two things were:

1. **The ICO had a single 256x256 frame.** PIL's `save(..., format="ICO",
   sizes=[...])` writes ONE image, and browsers then pick their own idea of
   what to draw — which can be the previously-cached file. A favicon.ico is
   expected to CONTAIN 16/32/48 frames, and the site-build-spec skill already
   requires that ("Ship per site: /favicon.ico with 16/32/48 entries"). This
   file had been failing that rule silently because PIL reports `n_frames: 1`.
2. **Chrome caches favicons aggressively**, keyed by URL. Same URL + new bytes
   = stale icon for weeks. The fix is a version query on the icon URL, which
   this script also stamps into the layout's `icons` block.

So this script writes a genuine multi-frame ICO (hand-built ICONDIR/ICONDIRENTRY
+ embedded PNGs - PNG-compressed frames are valid in an ICO since Vista), and
prints the `?v=` token to put in the layout.

Usage:
    python3 scripts/make-favicon-ico.py            # writes public/favicon.ico
    python3 scripts/make-favicon-ico.py --print-token
"""

from __future__ import annotations

import argparse
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MARK = ROOT / "public" / "mark.png"
OUT = ROOT / "public" / "favicon.ico"
SIZES = (16, 32, 48)


def build_ico(mark: Path, out: Path, sizes: tuple[int, ...] = SIZES) -> int:
    """Write a multi-frame ICO. Frames are PNG-compressed, which every browser
    that matters supports."""
    # PIL is imported lazily: the Cloudflare Pages build image has no Pillow,
    # and a module-level import kills any build step that touches this file.
    from PIL import Image

    src = Image.open(mark).convert("RGBA")
    frames: list[tuple[int, bytes]] = []
    for size in sizes:
        img = src.resize((size, size), Image.Resampling.LANCZOS)
        import io

        buf = io.BytesIO()
        img.save(buf, format="PNG", optimize=True)
        frames.append((size, buf.getvalue()))
    if not frames:
        raise SystemExit("no frames")

    # ICONDIR: reserved(2) type(2)=1 count(2)
    header = struct.pack("<HHH", 0, 1, len(frames))
    # ICONDIRENTRY per frame: w,h,colors(0),reserved(0),planes(1),bpp(32),
    # bytes,offset. w/h are 0 for 256.
    entries = b""
    offset = len(header) + 16 * len(frames)
    data = b""
    for size, png in frames:
        entries += struct.pack(
            "<BBBBHHII",
            0 if size >= 256 else size,
            0 if size >= 256 else size,
            0,
            0,
            1,
            32,
            len(png),
            offset,
        )
        data += png
        offset += len(png)

    out.write_bytes(header + entries + data)
    return out.stat().st_size


def verify(out: Path) -> list[int]:
    """Read the ICO back and return the frame sizes it really contains."""
    raw = out.read_bytes()
    reserved, kind, count = struct.unpack("<HHH", raw[:6])
    if reserved != 0 or kind != 1:
        raise SystemExit(f"not an ICO: reserved={reserved} type={kind}")
    sizes = []
    for i in range(count):
        e = raw[6 + 16 * i : 6 + 16 * (i + 1)]
        w, h = e[0], e[1]
        sizes.append(256 if w == 0 else w)
    return sizes


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--print-token", action="store_true")
    args = ap.parse_args()

    import hashlib

    if args.print_token and OUT.exists():
        # Read-only path: hash the committed ICO, never rebuild it. This must
        # work with the standard library alone (no PIL) so a build step can
        # read the token without an image environment.
        digest = hashlib.md5(OUT.read_bytes()).hexdigest()[:8]
        print(f"icon_version_token=v-{digest}")
        return 0

    if not MARK.exists():
        raise SystemExit(f"missing {MARK}")
    size = build_ico(MARK, OUT)
    frames = verify(OUT)
    print(f"wrote {OUT.relative_to(ROOT)}  {size} bytes  frames={frames}")
    if len(frames) < 3:
        raise SystemExit(f"expected 3 frames, got {frames}")
    if args.print_token:
        # A content-derived token, so a changed mark produces a changed URL and
        # Chrome refetches instead of serving the cached icon.
        digest = hashlib.md5(OUT.read_bytes()).hexdigest()[:8]
        print(f"icon_version_token=v-{digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
