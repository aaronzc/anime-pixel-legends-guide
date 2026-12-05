#!/usr/bin/env python3
"""Standalone entry point for the shared translation-review gate.

The rules live in `translation_review_gate.py` next to this file, so this
checker and `check_multilingual_release.py` cannot disagree about the same
receipt. Before the split they did, and that is why a single green light could
not be trusted (owner directive, 2026-11-23).

    python3 check_translation_review.py --dict-dir <messages dir> \
        --review-dir <docs/translation-review> --locales en,ko,fr,id,vi
    python3 check_translation_review.py ... --record   # after a review

What this now enforces (the standalone checker used to enforce only 1-4):
  1. a receipt exists for every locale whose copy is translated
  2. `dict_sha256` equals the current file hash
  3. `verdict` is `pass`
  4. every finding is `applied` or `dismissed` WITH a reason
  5. `strings_reviewed` covers the prose strings the receipt claims to cover
  6. the reviewer is INDEPENDENT — no same-session/self-review wording, and an
     identifiable different executor (delegation id, subagent id or an explicit
     "independent" marker)
  7. a scoped receipt must cover every English key that changed since the last
     recorded review
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from translation_review_gate import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
