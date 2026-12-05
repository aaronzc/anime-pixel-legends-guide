#!/usr/bin/env python3
"""Serve a static export while mapping clean routes to sibling .html files.

Usage:
  python3 scripts/serve-static-clean-urls.py out 38402

A Next static export with trailingSlash=false emits `foo.html`; Python's stock
http.server returns 404 for `/foo`. This server maps `/foo` to `foo.html` so
screenshot and mobile QA exercise the same clean URLs that Pages serves.
"""
from __future__ import annotations

import http.server
import os
import sys
from pathlib import Path


class CleanUrlHandler(http.server.SimpleHTTPRequestHandler):
    root: Path

    def __init__(self, *args, directory: str | None = None, **kwargs):
        super().__init__(*args, directory=directory, **kwargs)

    def translate_path(self, path: str) -> str:
        raw = path.split("?", 1)[0].split("#", 1)[0].lstrip("/")
        relative = Path(os.path.normpath(raw))
        if str(relative) in {"", "."}:
            relative = Path("index.html")
        candidate = self.root / relative
        if candidate.is_dir():
            index = candidate / "index.html"
            flat = candidate.with_suffix(".html")
            candidate = index if index.is_file() or not flat.is_file() else flat
        if not candidate.exists() and candidate.suffix != ".html":
            html = candidate.with_suffix(".html")
            if html.exists():
                candidate = html
        # Do not serve files outside the static export root.
        try:
            candidate.resolve().relative_to(self.root.resolve())
        except ValueError:
            return str(self.root / "404.html")
        return str(candidate)

    def log_message(self, *_args):
        pass


def main() -> None:
    export_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "out").resolve()
    port = int(sys.argv[2] if len(sys.argv) > 2 else "38402")
    if not (export_dir / "index.html").is_file():
        raise SystemExit(f"No index.html in static export: {export_dir}")
    CleanUrlHandler.root = export_dir
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), CleanUrlHandler) as server:
        print(f"Serving {export_dir} at http://127.0.0.1:{port}")
        server.serve_forever()


if __name__ == "__main__":
    main()
