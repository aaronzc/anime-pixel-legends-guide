#!/usr/bin/env python3
"""Measure page substance in a built static export and flag invented facts.

Two questions, one command:

1. How many words does each route actually render? A page that answers a query
   but carries 250 words is not finished, whatever the build says.
2. Does the page text contain a 3+ digit number that appears nowhere in the
   curated data files? That is the signature of a fact typed from memory.

    python3 verify_page_substance.py /path/to/repo
    python3 verify_page_substance.py /path/to/repo --min-words 800 --min-table-words 350

Exit 1 when a task page is thin or a number cannot be traced. `/`, `/about`,
`/privacy`, `/contact` and `404` are exempt from the floor.

TWO TIERS OF FLOOR (主公, 2026-11-19: "表格页也要限一下字数，不能太少，但不用像叙述页那么多")

A page that answers in TABLES is judged by module completeness, but it is not
exempt from a floor - a table page that renders three rows and nothing else is
still thin. So a table-dense page gets its own, LOWER floor:

    narrative task page   --min-words        (default 650, raised to 800 for a rich build)
    table-dense page      --min-table-words  (default 350)

A page counts as table-dense when its rendered HTML carries a real table, so the
tier is decided by the ARTIFACT, not by a hand-maintained route list that can
drift from what the site actually ships.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

# Structural values, not facts: list indices, HTTP codes, small counts.
LOCALE_PREFIXES = {
    "ar", "da", "de", "es", "fi", "fil", "fr", "id", "it", "ja", "ko", "ms",
    "nl", "pl", "pt", "ro", "ru", "sv", "th", "tl", "tr", "uk", "vi", "zh",
}


IGNORE = {"0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "12", "16", "25",
          "100", "200", "201", "301", "404", "500"}


class TaskText(HTMLParser):
    """Read visible task text, not head/chrome/hidden padding.

    Prefer <main> when present; accept fragments for the table unit tests.
    Inline elements do not split a word; block elements separate their text.
    This is static visibility only, not a substitute for browser geometry.
    """
    VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
    BLOCKS = {'p', 'div', 'section', 'article', 'header', 'main', 'h1', 'h2', 'h3', 'h4', 'li', 'ul', 'ol', 'tr', 'td', 'th', 'table', 'caption', 'aside', 'figure', 'figcaption', 'dl', 'dt', 'dd', 'br'}
    EXCLUDED = {'head', 'script', 'style', 'template', 'noscript', 'nav', 'footer'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.main_parts = []
        self.other_parts = []
        self.main_table_parts = []
        self.other_table_parts = []
        self.saw_main = False
        self.lang = 'en'
        self.table_records = {}

    @property
    def table_parts(self):
        return self.main_table_parts if self.saw_main else self.other_table_parts

    @property
    def table_rows(self):
        return sum(1 for row in self.table_records.values()
                   if row['data'] and not row['header']
                   and (row['main'] or not self.saw_main))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        inherited = self.stack[-1] if self.stack else (None, False, False, False, None)
        hidden = ('hidden' in a or str(a.get('aria-hidden', '')).lower() == 'true'
                  or bool(re.search(r'(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?)(?:\s*!important)?\s*(?:;|$)', a.get('style') or '', re.I)))
        blocked = inherited[1] or tag in self.EXCLUDED or hidden
        in_main = inherited[2] or tag == 'main'
        in_table = inherited[3] or tag == 'table'
        row_id = inherited[4]
        if tag == 'html':
            self.lang = a.get('lang') or 'en'
        if tag == 'main':
            self.saw_main = True
        if tag == 'tr' and in_table and not blocked:
            row_id = len(self.table_records) + 1
            self.table_records[row_id] = {
                'main': in_main,
                'header': any(frame[0] == 'thead' for frame in self.stack),
                'data': False,
            }
        if tag in self.BLOCKS and not blocked:
            (self.main_parts if in_main else self.other_parts).append(' ')
            if in_table:
                (self.main_table_parts if in_main else self.other_table_parts).append(' ')
        if tag not in self.VOID:
            self.stack.append((tag, blocked, in_main, in_table, row_id))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        state = self.stack[-1] if self.stack else (None, False, False, False, None)
        if tag in self.BLOCKS and not state[1]:
            (self.main_parts if state[2] else self.other_parts).append(' ')
            if state[3]:
                (self.main_table_parts if state[2] else self.other_table_parts).append(' ')
        for i in range(len(self.stack)-1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        state = self.stack[-1] if self.stack else (None, False, False, False, None)
        if state[1]:
            return
        (self.main_parts if state[2] else self.other_parts).append(data)
        if state[3]:
            (self.main_table_parts if state[2] else self.other_table_parts).append(data)
            if data.strip() and state[4] is not None and any(frame[0] == 'td' for frame in self.stack):
                self.table_records[state[4]]['data'] = True

    def text(self):
        return re.sub(r'\s+', ' ', ''.join(self.main_parts if self.saw_main else self.other_parts)).strip()


def parse_task(html: str) -> TaskText:
    parsed = TaskText()
    parsed.feed(html)
    return parsed


def strip_html(html: str) -> str:
    return parse_task(html).text()


def words(text: str, lang: str = 'en') -> int:
    # Whitespace/ASCII splitting undercounts Thai and splits Polish accents.
    # Node is already the site's build runtime. Fail loudly if segmentation
    # is unavailable instead of reporting a false zero/false pass.
    if lang.split('-')[0] in {'th', 'ja', 'zh', 'km', 'lo'}:
        code = "const fs=require('node:fs');const d=JSON.parse(fs.readFileSync(0,'utf8'));console.log([...new Intl.Segmenter(d.lang,{granularity:'word'}).segment(d.text)].filter(x=>x.isWordLike).length)"
        r = subprocess.run(['node', '-e', code], input=json.dumps({'text': text, 'lang': lang}), text=True, capture_output=True)
        if r.returncode:
            raise RuntimeError('word segmentation failed: ' + r.stderr[:300])
        return int(r.stdout.strip())
    return len(re.findall(r"[^\W_]+(?:['’][^\W_]+)*", text, re.UNICODE))


def table_density(html: str) -> tuple[bool, int]:
    """Is this page table-DRIVEN, and how many table rows does it render?

    Decided from the ARTIFACT, not from a route list, so the tier cannot drift
    from what the site actually ships.

    A page that merely CONTAINS a table is not table-driven: a narrative guide
    often carries one comparison table inside a lot of prose, and it should be
    judged by the narrative floor. So the test is the PROPORTION of the page
    that the tables occupy - the tables' text against the page's text - plus a
    row count, because a 2-row table is a fact box, not an answer.

    A page with a table but no rows is not table-driven either - it is thin.
    """
    parsed = parse_task(html)
    rows = parsed.table_rows
    if rows == 0:
        return False, 0
    table_text = re.sub(r'\s+', ' ', ''.join(parsed.table_parts))
    total_text = parsed.text()
    total_words = words(total_text, parsed.lang)
    if total_words == 0:
        return False, rows
    share = words(table_text, parsed.lang) / total_words
    # The threshold is MEASURED, not guessed. On the 2026-11-18 throwaseed export
    # the table-driven pages sat at 0.27-0.33 share (/codes 22 rows, /game-passes
    # 12 rows, /how-to-throw 14 rows) while narrative pages that merely contain a
    # table sat at 0.03-0.16 (/ 8 rows, /modes 4 rows, /pull-ups 6 rows). 0.25
    # separates the two groups; a row count of 3 keeps a 1-row fact box narrative.
    return share >= 0.25 and rows >= 3, rows


def corpus(repo: Path) -> str:
    """Every fact source the site ships.

    A repo that keeps its frozen facts in `src/data/*.json` (the standard
    layout for this portfolio) has its prices, counts and dates THERE, not in
    a TypeScript module. Scanning only `*.ts` reported every real pass price
    as an "invented number" — a false positive that trains the reader to
    ignore the flag. The JSON payload is a first-class corpus.
    """
    parts = []
    for base in ("src/lib/data", "src/lib"):
        d = repo / base
        if not d.exists():
            continue
        for f in d.rglob('*'):
            if f.is_file() and f.suffix in {'.ts', '.json'}:
                parts.append(f.read_text(encoding='utf-8', errors='replace'))
    data = repo / "src" / "data"
    if data.exists():
        # rglob, not glob: several repos nest the payloads (`src/data/words/*.json`),
        # and a non-recursive glob made every rendered badge count look invented —
        # sweepthemoon reported 193 untraced numbers of which 7 survived once the
        # nested files were read.
        for f in data.rglob("*.json"):
            parts.append(f.read_text(encoding="utf-8", errors="replace"))
    return "\n".join(parts)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("repo")
    ap.add_argument("--min-words", type=int, default=650)
    ap.add_argument(
        "--min-table-words",
        type=int,
        default=350,
        help="floor for a table-dense page (a page whose HTML carries a real table with rows)",
    )
    ap.add_argument("--exempt", default="index,privacy,contact,about,404")
    ap.add_argument('--json', action='store_true', help='emit exact measured route rows as JSON')
    args = ap.parse_args()
    repo = Path(args.repo).resolve()
    out = repo / 'out'
    if not out.exists():
        print(f'no build output at {out}; run the build first', file=sys.stderr)
        return 1
    exempt = {e.strip().strip('/') for e in args.exempt.split(',') if e.strip()}
    data = corpus(repo)
    thin, invented, records = [], [], []
    pages = sorted(p for p in out.rglob('*.html')
                   if p.name != '404.html'
                   and not {'404', '_not-found', '_next'}.intersection(p.relative_to(out).parts[:-1]))
    if not pages:
        print('no exported HTML routes were measured', file=sys.stderr)
        return 1
    for page in pages:
        rel = page.relative_to(out).as_posix()
        path = rel[:-5]
        path = path[:-6] if path.endswith('/index') else '' if path == 'index' else path
        route = '/' + path
        raw = page.read_text(encoding='utf-8', errors='replace')
        parsed = parse_task(raw)
        text = parsed.text()
        count = words(text, parsed.lang)
        is_table, rows = table_density(raw)
        floor = args.min_table_words if is_table else args.min_words
        parts = [s for s in route.split('/') if s]
        # Strip the locale prefix by the URL, not by `lang`: Filipino is `tl` in the
        # URL and was `fil` in `<html lang>` for two sites, so `/tl/about` kept its
        # prefix, stopped matching the exempt list and was reported thin at 402 words
        # (measured 2026-11-22 on survive-your-ideas). A URL prefix is the routing
        # fact; `lang` is the document fact, and they are allowed to differ.
        if parts and parts[0].lower() in LOCALE_PREFIXES:
            parts = parts[1:]
        base = '/'.join(parts)
        is_exempt = not base or base in exempt
        flagged = count < floor and not is_exempt
        if flagged:
            thin.append({'route': route, 'words': count, 'floor': floor})
        numbers = sorted(n for n in set(re.findall(r'\b\d{3,}\b', text)) if n not in IGNORE and n not in data)
        invented.extend({'route': route, 'number': n} for n in numbers)
        records.append({'route': route, 'language': parsed.lang, 'words': count,
                        'kind': 'table' if is_table else 'narrative', 'table_rows': rows,
                        'floor': None if is_exempt else floor, 'thin': flagged,
                        'untraced_numbers': numbers})
        if not args.json:
            flag = f'  <-- THIN (floor {floor}{", table page" if is_table else ""})' if flagged else ''
            tier = f'table/{rows}r' if is_table else 'narrative'
            print(f'  {route:32} {count:5} words  [{tier}]{flag}')
    report = {'routes_checked': len(records), 'routes': records, 'thin': thin, 'untraced_numbers': invented,
              'floors': {'narrative': args.min_words, 'table': args.min_table_words}}
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f'\nmeasured routes: {len(records)}')
        if thin:
            print(f'thin pages: {len(thin)} (narrative floor {args.min_words}, table-page floor {args.min_table_words})')
            for row in thin[:20]:
                print(f"   {row['route']:32} {row['words']}")
        if invented:
            print(f'numbers not found in the data corpus: {len(invented)}')
            for row in invented[:20]:
                print(f"   {row['route']:32} {row['number']}")
        else:
            print('numbers: every 3+ digit value also appears in the data corpus')
    return 1 if thin or invented else 0


if __name__ == "__main__":
    sys.exit(main())
