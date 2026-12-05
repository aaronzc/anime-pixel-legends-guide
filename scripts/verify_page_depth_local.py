#!/usr/bin/env python3
"""The ONE page-depth contract: classify each exported route by page type and
apply that type's floor. This script is the executable form of
site-build-spec/references/page-depth-contract.md.

Every floor in this file comes from the measured live portfolio (2026-11-24):
the page types, the per-type minimum and the exception rule are one contract,
not one number per repository.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from verify_page_substance import (  # noqa: E402
    LOCALE_PREFIXES,
    parse_task,
    table_density,
    words,
)

# --- The contract table. Change a number HERE and nowhere else. ---------------

# Page type -> (floor, mode). "narrative" pages are measured by words;
# "table" pages get the lower table floor; "module" pages are measured by their
# modules and carry a word floor only as a thin-page tripwire.
CONTRACT = {
    "task": (450, "narrative"),        # the player's main task page
    "support": (350, "narrative"),     # orientation / navigation / first-session pages
    "purchase": (650, "narrative"),    # the pass / price decision page
    "home": (450, "narrative"),        # dashboard
    "policy": (300, "module"),         # About / Privacy / Contact
}

# A table-driven page answers its query with rows, so it gets its own lower
# floor. Measured on the live portfolio, a table page that renders a real
# table is complete well below the narrative floor.
TABLE_FLOOR = 450

# A localized copy may run shorter than its English original. Prose languages
# run a few percent shorter; CJK runs far shorter by whitespace count, so the
# ratio is applied to the WORD floor and the CJK case is handled by the
# segmentation-aware word counter instead of by a bigger discount.
LOCALIZED_LENGTH_RATIO = 0.85
POLICY_MODULE_REQUIREMENTS = {
    # Each policy page must carry these CONCRETE facts. Length is NOT enough:
    # a 400-word page that lists nothing is thinner than a 200-word page that
    # answers every question a reader would send.
    # Each entry is (alternative keywords, label). ONE match satisfies it.
    # The keywords are the wording real pages actually use - section headings
    # like "Scope", "Services", "Choices", "Maintainer", not invented phrases.
    "/about": [
        # Scope can be stated as a coverage section or as an identity section that
        # names the pages and the place ID; both answer "what does this guide cover".
        (["what we cover", "what the guide covers", "scope", "this guide covers",
          "what this site is", "what it covers", "what the pages cover",
          # Real pages also title this section as an identity line
          # ("Which game this covers" / "Covers only <game>"). Verified
          # 2026-11-30 on survive-your-ideas-guide, whose About states scope
          # as "Which game this covers" and was reported as missing it.
          "which game this covers", "game this covers", "covers only this game"],
         "what the guide covers"),
        # Provenance is the same fact whether the page titles it "Sources",
        # "Where the facts come from", "How facts are sourced/published" or
        # "How numbers are obtained", and whether it names endpoints or records.
        (["sources", "official listing", "official api", "dated third-party",
          "where the facts come from", "how facts are sourced", "how facts are published",
          "how facts are loaded", "how numbers are obtained", "facts come from",
          "official endpoints", "official roblox listing", "product records"],
         "where each fact comes from"),
        (["correction", "looks wrong", "outdated", "report", "re-check",
          "if something here is wrong"],
         "how a correction is handled"),
        (["independent", "player guide", "written by players", "not run by", "no accounts"],
         "site identity"),
    ],
    "/privacy": [
        (["no login or account system", "no account system", "no sign-up", "nothing on the reader",
          "no profile", "static site"], "what is stored"),
        (["cloudflare web analytics", "analytics", "page views", "page-view"],
         "the analytics actually deployed"),
        (["adsense", "google script", "third part", "youtube", "adsbygoogle"],
         "every third-party script loaded"),
        (["does not", "not used", "no ad network", "not collect", "no affiliate"],
         "what is not collected"),
        (["leaves this site", "new tab", "outbound", "own terms", "external link"],
         "outbound links leave the site"),
        (["effective date", "last updated", "updated on", "as of"],
         "an effective date"),
    ],
    "/contact": [
        (["no contact form", "no account system", "no mailbox", "no ticket queue", "no form",
          "does not provide a mailbox"], "no form and no mailbox, said plainly"),
        (["official roblox play listing", "official channels", "the developer", "game support",
          "developer's responsibility", "official roblox listing"],
         "where game and account issues go"),
        (["place id", "what the game showed", "include", "re-check the dated"],
         "what to include in a report"),
        (["we cannot", "not this guide", "not a support desk", "not the developer",
          "not a support hotline"], "no response-time promise"),
    ],
}

SUPPORT_ROUTES = {
    "/which-game", "/start-here", "/beginner-guide", "/getting-started",
    "/how-to-redeem-codes", "/how-to-play", "/faq", "/support", "/help",
    "/glossary", "/first-steps", "/new-player", "/basic", "/basics",
    "/first-session", "/controls",
}
PURCHASE_ROUTES = {
    "/game-passes", "/gamepasses", "/passes", "/premium", "/store",
    "/shop", "/buy", "/pricing",
}
POLICY_ROUTES = {"/about", "/privacy", "/contact"}
HOME_ROUTES = {"/"}


NON_PAGE_ROUTES = {"/404", "/_not-found", "/_next", "/robots", "/sitemap"}


def classify(base: str) -> str:
    """Classify by the LOCALE-STRIPPED base path.

    A localized route (/de/privacy) is the same page type as its English
    original (/privacy). Classifying the localized path as a task page would
    apply the 650-word narrative floor to a policy page in another language
    and report the same page twice.
    """
    if base in HOME_ROUTES:
        return "home"
    if base in POLICY_ROUTES:
        return "policy"
    if base in PURCHASE_ROUTES:
        return "purchase"
    if base in SUPPORT_ROUTES:
        return "support"
    return "task"


def repo_out(repo: Path) -> Path:
    out = repo / "out"
    if not out.exists():
        print(f"no build output at {out}; run the build first", file=sys.stderr)
        raise SystemExit(1)
    return out


def exported_pages(out: Path) -> list[Path]:
    pages = sorted(
        p for p in out.rglob("*.html")
        if p.name != "404.html"
        and not {"404", "_not-found", "_next"}.intersection(p.relative_to(out).parts[:-1])
    )
    if not pages:
        print("no exported HTML routes were measured", file=sys.stderr)
        raise SystemExit(1)
    return pages


def route_of(page: Path, out: Path) -> str:
    rel = page.relative_to(out).as_posix()
    path = rel[:-5]
    path = path[:-6] if path.endswith("/index") else "" if path == "index" else path
    return "/" + path


def base_route(route: str) -> str:
    parts = [s for s in route.split("/") if s]
    if parts and parts[0].lower() in LOCALE_PREFIXES:
        parts = parts[1:]
    return "/" + "/".join(parts)


# Requirements that only make sense when the site actually offers a way to
# contact or report. A contact page that plainly states "no contact form, no
# account system, game support goes to the official listing" is COMPLETE - it
# has nothing to put in a report and nothing to promise a response for.
# Measured 2026-11-24 on punch-out-of-prison: a fully adequate /contact page
# was reported as missing both of these, so the checker was demanding copy for
# a channel that does not exist.
CHANNEL_DEPENDENT = {"what to include in a report", "no response-time promise"}
NO_CHANNEL_LABEL = "no form and no mailbox, said plainly"


def module_checks(route: str, text: str) -> list[str]:
    """A policy page must actually carry its modules; length is not enough."""
    problems = []
    low = text.lower()
    satisfied = set()
    for alternatives, label in POLICY_MODULE_REQUIREMENTS.get(route, []):
        if any(a.lower() in low for a in alternatives):
            satisfied.add(label)
        else:
            problems.append(f"{route} module missing: {label}")
    if NO_CHANNEL_LABEL in satisfied:
        problems = [p for p in problems
                    if p.rsplit(": ", 1)[-1] not in CHANNEL_DEPENDENT]
    return problems



def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("repo")
    ap.add_argument("--json", action="store_true", help="emit exact measured route rows as JSON")
    ap.add_argument(
        "--overrides",
        default="",
        help="repo-specific overrides, e.g. 'task=600,/faq=500'. A site's OWN floor "
             "may only be HIGHER than the shared default, never lower, unless the "
             "owner's accepted exception is recorded in the site spec.",
    )
    args = ap.parse_args()
    repo = Path(args.repo).resolve()
    out = repo_out(repo)
    floors = {k: v for k, v in CONTRACT.items()}
    for item in filter(None, args.overrides.split(",")):
        key, _, value = item.partition("=")
        if key not in floors:
            print(f"unknown page type in --overrides: {key}", file=sys.stderr)
            return 2
        floors[key] = (int(value), floors[key][1])

    records, thin, module_failures = [], [], []
    for page in exported_pages(out):
        route = route_of(page, out)
        base = base_route(route)
        raw = page.read_text(encoding="utf-8", errors="replace")
        parsed = parse_task(raw)
        text = parsed.text()
        count = words(text, parsed.lang)
        is_table, rows = table_density(raw)
        page_type = "task" if base in NON_PAGE_ROUTES else classify(base)
        if base in NON_PAGE_ROUTES:
            continue
        floor, mode = floors[page_type]
        # A localized page is judged against the English floor RELATIVE to its
        # English original, not against the English floor itself: a natural
        # language runs a few percent shorter, and CJK scripts run far shorter
        # by whitespace count. Measured on this portfolio, the localized
        # copies of /map run 299-325 words against 323 in English.
        route_parts = [s for s in route.split("/") if s]
        is_english = not route_parts or route_parts[0].lower() not in LOCALE_PREFIXES
        effective = TABLE_FLOOR if (is_table and page_type == "task") else floor
        if not is_english:
            effective = int(effective * LOCALIZED_LENGTH_RATIO)
        flagged = count < effective
        # Module requirements are English-word requirements. A localized policy
        # page cannot be judged by English keywords, so the check applies to the
        # English original only; the localized copy is judged by the locale
        # review gate and by its own length rule.
        problems = module_checks(base, text) if (page_type == "policy" and is_english) else []
        if page_type == "policy" and base not in POLICY_MODULE_REQUIREMENTS:
            problems.append(f"{base} is a policy route with no declared module requirements")
        if problems:
            module_failures.extend(problems)
        if flagged:
            thin.append({"route": route, "page_type": page_type, "words": count, "floor": effective})
        records.append({
            "route": route, "page_type": page_type, "words": count, "floor": effective,
            "kind": "table" if is_table else "narrative", "table_rows": rows,
            "thin": flagged, "module_problems": problems,
        })

    if args.json:
        print(json.dumps({
            "routes": records, "thin": thin, "module_failures": module_failures,
            "floors": {k: v[0] for k, v in floors.items()}, "table_floor": TABLE_FLOOR,
        }, indent=2))
    else:
        for r in records:
            flag = "  <-- THIN" if r["thin"] else ""
            print(f"  {r['route']:44s} {r['words']:5d} words  {r['page_type']:9s} "
                  f"floor {r['floor']:4d}{flag}")
        print(f"\nmeasured routes: {len(records)}")
        print(f"thin pages: {len(thin)}")
        for t in thin:
            print(f"   {t['route']} {t['words']} words ({t['page_type']}, floor {t['floor']})")
        if module_failures:
            print(f"policy module failures: {len(module_failures)}")
            for p in module_failures:
                print("   " + p)
    if thin or module_failures:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
