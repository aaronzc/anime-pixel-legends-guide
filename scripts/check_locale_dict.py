#!/usr/bin/env python3
"""Validate a translated locale dictionary against its English source.

Run this BEFORE any build. It catches the failures that a JSON parse cannot:
a dropped key, a changed number, a lost placeholder, a still-English string, a
broken markdown marker, or an array whose item order drifted.

Usage:
  python3 check_locale_dict.py --en <en.json> --target <xx.json> [--lang xx]
                               [--allow-identical key1,key2]
                               [--json out.json]

Exit 0 only when every check passes.

Checks
  1. key parity in BOTH directions (missing / extra), including array indices
  2. number set equality per string (digits, %, currency, "1,200", "x2", "+15")
  3. placeholder set equality ({name}, %s, %d, [[...]], <b> style tags)
  4. identical-to-English: any long string equal to the source is reported; a
     proper noun of <=N words is allowed only when named in --allow-identical
  5. markdown-lite marker multiset per string (**bold**, *em*, `code`, [label](url))
  6. empty translated strings
  7. `_status` must read `translated`

The report is machine-readable so a review pass can act on exact key paths.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

# A number token, NOT its trailing punctuation: `17.` in "17. Okt 2026" is the
# German ordinal dot, and `404,` is a translated comma. Capturing the separators
# as part of the token produced 27 false drifts on de.json (2026-11-21).
NUMBER_RE = re.compile(r"\d+(?:[,.]\d+)*")
PLACEHOLDER_RE = re.compile(r"\{[a-z_][a-z0-9_]*\}|%[sd%]|\[\[[^\]]+\]\]|<[a-z/][a-z0-9]*>")
# Compare the STRUCTURE only. A translated link label or a translated bold
# phrase is correct work, so matching the whole `[label](url)` token reported
# every translated link as "broken markdown" (8 false hits on ru.json).
_MARKER_SHAPE = re.compile(r"\*\*|`|\]\(|\[|\n")
PROPER_NOUN_WORDS = 3

# Values that are not prose and must stay byte-identical in every locale:
# URLs, absolute/relative asset paths, ids/slugs (no spaces), ISO dates and
# enum discriminators. Reporting these as "untranslated" buried the real
# signal under 59 false positives on every file (2026-11-21).
NOT_PROSE_RE = re.compile(
    r"^(?:https?://|mailto:|/|#)\S*$"
    r"|^\d{4}-\d{2}-\d{2}"
    r"|^[\w.\-]+(?::[\w.\-]+)+$"
    r"|^[\w\-]+/[\w\-/]*$"
)


def is_prose(value: str) -> bool:
    v = value.strip()
    if len(v) <= 12 or " " not in v:
        return False
    return not NOT_PROSE_RE.match(v)


def flatten(obj, prefix: str = "") -> dict[str, str]:
    out: dict[str, str] = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            out.update(flatten(v, f"{prefix}.{k}" if prefix else k))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            out.update(flatten(v, f"{prefix}[{i}]"))
    else:
        out[prefix] = "" if obj is None else str(obj)
    return out


THOUSANDS_SPACE = re.compile(r"(?<=\d)[ \u00a0\u202f](?=\d{3}\b)")
THOUSANDS_MARK = re.compile(r"(?<=\d)[.,](?=\d{3}\b)")
DECIMAL_COMMA = re.compile(r"(?<=\d),(?=\d{1,2}(?!\d))")

# A month is a WORD that different languages spell differently, and a numeric
# month is a word written as digits. Verified 2026-11-23 on bey-rivals ko.json:
# English `22 November 2026` extracts the numbers 22 and 2026 while a CORRECT
# Korean `2026년 11월 22일` extracts 2026, 11 and 22 — so the gate reported a
# correct translation as "number drift". The same happened to `mid-November`
# vs `11월 중순`. The fix is to rewrite every month expression, in any supported
# language and in the `11월` numeric form, to the ENGLISH month word before
# numbers are extracted. The month then contributes no digits on either side,
# and every date keeps its day and year on both sides.
MONTH_WORDS = ["January", "February", "March", "April", "May", "June",
               "July", "August", "September", "October", "November", "December"]

# lowercase alias -> English month word. Only entries that cannot collide with a
# common lowercase English verb; `may`/`march` are handled by the capitalised
# English pattern below instead of this table.
MONTH_ALIASES = {
    "janvier": "January", "januari": "January", "janeiro": "January",
    "enero": "January", "januar": "January", "gennaio": "January",
    "stycznia": "January", "января": "January", "enero": "January",
    "février": "February", "fevrier": "February", "februari": "February",
    "fevereiro": "February", "febrero": "February", "februar": "February",
    "febbraio": "February", "lutego": "February", "февраля": "February",
    "mars": "March", "maret": "March", "março": "March", "marco": "March",
    "marzo": "March", "märz": "March", "maerz": "March", "marzec": "March",
    "marca": "March", "марта": "March",
    "avril": "April", "april": "April", "abril": "April", "kwiecień": "April",
    "kwietnia": "April", "апреля": "April",
    "mai": "May", "mei": "May", "maio": "May", "mayo": "May", "maggio": "May",
    "maja": "May", "мая": "May",
    "juin": "June", "juni": "June", "junho": "June", "junio": "June",
    "giugno": "June", "czerwca": "June", "июня": "June",
    "juillet": "July", "juli": "July", "julho": "July", "julio": "July",
    "luglio": "July", "lipca": "July", "июля": "July",
    "août": "August", "aout": "August", "agustus": "August",
    "agosto": "August", "sierpnia": "August", "августа": "August",
    "septembre": "September", "september": "September", "septiembre": "September",
    "setembro": "September", "settembre": "September", "września": "September",
    "сентября": "September",
    "octobre": "October", "oktober": "October", "octubre": "October",
    "outubro": "October", "ottobre": "October", "października": "October",
    "октября": "October",
    "novembre": "November", "november": "November", "noviembre": "November",
    "novembro": "November", "listopada": "November", "ноября": "November",
    "décembre": "December", "decembre": "December", "desember": "December",
    "diciembre": "December", "dezembro": "December", "dicembre": "December",
    "grudnia": "December", "декабря": "December",
}
_MONTH_ALIAS_RE = re.compile(
    r"\b(" + "|".join(sorted(MONTH_ALIASES, key=len, reverse=True)) + r")\b",
    re.IGNORECASE)
# English month words must be capitalised: lowercase `may`/`march` are verbs.
_MONTH_EN_RE = re.compile(r"\b(" + "|".join(MONTH_WORDS) + r")\b")
# Korean/Japanese/Chinese numeric months: `11월`, `11月`.
_CJK_MONTH_RE = re.compile(r"(\d{1,2})\s*[월月]")
# Vietnamese writes months as a phrase and also as `tháng 11`.
_VI_MONTH_RE = re.compile(
    r"\btháng\s+(mười\s+hai|mười\s+một|mười|chín|tám|bảy|sáu|năm|tư|bốn|ba|hai|một|\d{1,2})\b",
    re.IGNORECASE)
_VI_MONTHS = {
    "một": 1, "mười một": 11, "hai": 2, "ba": 3, "bốn": 4, "tư": 4, "năm": 5,
    "sáu": 6, "bảy": 7, "tám": 8, "chín": 9, "mười": 10, "mười hai": 12,
}
# Small English number words. A translation may legitimately write `phase 1`
# where English wrote `phase one`, and `1次` where English wrote `a sweep`, and
# `5つ` where English wrote `five passes`, so an extra target digit is benign
# when the English side spells that number.
NUMBER_WORDS = {
    0: ("zero", "nought"),
    1: ("one", "first", "single", "a", "an"),
    2: ("two", "second", "pair"),
    3: ("three", "third"),
    4: ("four", "fourth"),
    5: ("five", "fifth"),
    6: ("six", "sixth"),
    7: ("seven", "seventh"),
    8: ("eight", "eighth"),
    9: ("nine", "ninth"),
    10: ("ten", "tenth"),
    11: ("eleven", "eleventh"),
    12: ("twelve", "twelfth"),
    20: ("twenty", "twentieth"),
    30: ("thirty", "thirtieth"),
    40: ("forty", "fortieth"),
    50: ("fifty", "fiftieth"),
    60: ("sixty", "sixtieth"),
    70: ("seventy", "seventieth"),
    80: ("eighty", "eightieth"),
    90: ("ninety", "ninetieth"),
    100: ("hundred", "hundredth"),
    1000: ("thousand", "thousandth"),
}


def _canonicalize_months(s: str) -> str:
    """Rewrite every month expression to its English month word.

    Applying this to BOTH sides makes a date contribute the same digits
    (day + year) in every language, so a localised date stops being reported
    as number drift while a wrong day or year is still caught.
    """
    s = _VI_MONTH_RE.sub(
        lambda m: MONTH_WORDS[
            _VI_MONTHS.get(m.group(1).lower().replace("  ", " "),
                           int(m.group(1)) if m.group(1).isdigit() else 1) - 1], s)
    s = _CJK_MONTH_RE.sub(
        lambda m: (MONTH_WORDS[int(m.group(1)) - 1]
                   if 1 <= int(m.group(1)) <= 12 else m.group(0)), s)
    s = _MONTH_ALIAS_RE.sub(lambda m: MONTH_ALIASES[m.group(1).lower()], s)
    return _MONTH_EN_RE.sub(lambda m: m.group(1), s)


def _explained_by_number_word(src: str, token: str) -> bool:
    """True when `token` is a small number the English source spells as a word.

    The English side must contain the word as a WHOLE word, so `a` only counts
    when it stands alone. A Japanese `5つ` for English `five passes` and a Korean
    `0보다 큰` for English `above zero` are both correct translations that the
    digit comparison could not see — measured 2026-11-23 on clean-the-moon ja:
    2 false drifts, both of them exactly this shape.
    """
    if not token.isdigit():
        return False
    words = NUMBER_WORDS.get(int(token))
    if not words:
        return False
    low = src.lower()
    return any(re.search(rf"\b{re.escape(w)}\b", low) for w in words)


def _explained_as_number_word(target: str, token: str) -> bool:
    """Allow an explicit number word in place of a source digit.

    An indefinite article is not a quantitative replacement: ``1%`` becoming
    ``A chance`` must fail. Only explicit number/ordinal words qualify here;
    the English-source article exception in the other direction is separate.
    """
    if not token.isdigit():
        return False
    words = tuple(w for w in NUMBER_WORDS.get(int(token), ()) if w not in {"a", "an"})
    if not words:
        return False
    low = target.lower()
    return any(re.search(rf"\b{re.escape(w)}\b", low) for w in words)


def _normalize_number_text(s: str) -> str:
    """Strip LOCALIZED group separators so `1,000` == `1.000` == `1 000`.

    Verified 2026-11-21 on criminal-simulator pt/pl/id: fifteen "number drifts"
    were pt-BR `1.699` for English `1,699` and `58,3` for `58.3` — correct
    localization reported as an error. A decimal comma becomes a dot; a dot or
    comma that groups exactly three digits becomes nothing.
    """
    s = _canonicalize_months(s)
    s = THOUSANDS_SPACE.sub("", s)
    s = THOUSANDS_MARK.sub("", s)
    return DECIMAL_COMMA.sub(".", s)


def nums(s: str) -> Counter:
    return Counter(m.group(0) for m in NUMBER_RE.finditer(_normalize_number_text(s)))


def compare(en_path: str | Path, target_path: str | Path,
            allow: set[str] | None = None, lang: str = "",
            names: list[str] | None = None) -> dict:
    """Compare one translated dictionary with English and return the report.

    Imported by `check_multilingual_release.py` so a release runs the same
    dictionary checks instead of each site carrying its own copy of them.

    `names` are official product/pass/badge names that CONTAIN DIGITS. A name is
    not a number: the pass "2x Swag Chance" makes a correct Spanish sentence read
    as number drift because the digit 2 has no English counterpart in that
    sentence. Names are stripped from both sides before numbers are compared, so
    the check sees only real quantities. Verified 2026-11-23 on how-to-fisch es.
    """
    allow = allow or set()
    names = [n for n in (names or []) if n]
    en_raw = json.loads(Path(en_path).read_text())
    tg_raw = json.loads(Path(target_path).read_text())
    en, tg = flatten(en_raw), flatten(tg_raw)
    # `_status` is file metadata, present in the target and optional in the
    # source: it is not copy and must not be counted as a key mismatch.
    for d in (en, tg):
        d.pop("_status", None)

    missing = sorted(set(en) - set(tg))
    extra = sorted(set(tg) - set(en))

    number_drift, placeholder_drift, marker_drift = [], [], []
    identical, empty = [], []
    for k, src in en.items():
        dst = tg.get(k)
        if dst is None:
            continue
        if not dst.strip() and src.strip():
            empty.append(k)
            continue
        src_cmp, dst_cmp = src, dst
        for name in names:
            src_cmp = src_cmp.replace(name, " ")
            dst_cmp = dst_cmp.replace(name, " ")
        if nums(src_cmp) != nums(dst_cmp):
            extra_nums = nums(dst_cmp) - nums(src_cmp)
            benign = all(_explained_by_number_word(src_cmp, t)
                         for t in extra_nums.elements())
            # The mirror case: the English source carries a quantity the target
            # DROPPED. Reporting only the extra direction let a translation lose
            # 1%/50%/90%/99%/100% from five calculator paragraphs and still pass
            # — measured 2026-11-23 on roll-a-stickman tl, where the numbers
            # 69/230/459 and 63.4% were left with nothing to attach to. A
            # missing digit is only benign when the TARGET spells the same
            # quantity as a word (`1%` -> `one percent`).
            missing_nums = nums(src_cmp) - nums(dst_cmp)
            benign_missing = all(_explained_as_number_word(dst_cmp, t)
                                 for t in missing_nums.elements())
            if not (benign and benign_missing):
                number_drift.append({"key": k,
                                     "en": sorted(nums(src_cmp).elements()),
                                     "target": sorted(nums(dst_cmp).elements()),
                                     "added": sorted(extra_nums.elements()),
                                     "dropped": sorted(missing_nums.elements())})
        if Counter(PLACEHOLDER_RE.findall(src)) != Counter(PLACEHOLDER_RE.findall(dst)):
            placeholder_drift.append({"key": k, "en": PLACEHOLDER_RE.findall(src), "target": PLACEHOLDER_RE.findall(dst)})
        if Counter(_MARKER_SHAPE.findall(src)) != Counter(_MARKER_SHAPE.findall(dst)):
            marker_drift.append({"key": k, "en": src[:80], "target": dst[:80],
                                 "shape_en": sorted(Counter(_MARKER_SHAPE.findall(src)).items()),
                                 "shape_target": sorted(Counter(_MARKER_SHAPE.findall(dst)).items())})
        if (dst.strip() == src.strip() and len(src.strip()) > 12
                and k not in allow and is_prose(src)):
            identical.append(k)

    status = tg_raw.get("_status")
    result = {
        "lang": lang or Path(target_path).stem,
        "keys_total": len(tg),
        "keys_expected": len(en),
        "missing": missing[:20],
        "missing_count": len(missing),
        "extra": extra[:20],
        "extra_count": len(extra),
        "number_drift": number_drift[:20],
        "number_drift_count": len(number_drift),
        "placeholder_drift": placeholder_drift[:20],
        "placeholder_drift_count": len(placeholder_drift),
        "marker_drift": marker_drift[:10],
        "marker_drift_count": len(marker_drift),
        "identical_count": len(identical),
        "identical_sample": identical[:20],
        "empty_count": len(empty),
        "empty_sample": empty[:10],
        "status_field": status,
    }
    # A proper noun left in English is legitimate ONLY when declared; anything
    # else that still matches the source means a sentence was never translated.
    result["ok"] = not any(
        (result["missing_count"], result["extra_count"], result["number_drift_count"],
         result["placeholder_drift_count"], result["marker_drift_count"],
         result["empty_count"])
    ) and status == "translated" and result["identical_count"] == 0

    return result


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--en", required=True)
    ap.add_argument("--target", required=True)
    ap.add_argument("--lang", default="")
    ap.add_argument("--allow-identical", default="")
    ap.add_argument("--names", default="", help="official names containing digits; never counted as numbers")
    ap.add_argument("--json", default="")
    args = ap.parse_args(argv)
    try:
        result = compare(args.en, args.target,
                         {k.strip() for k in args.allow_identical.split(",") if k.strip()},
                         args.lang,
                         [n.strip() for n in args.names.split("|") if n.strip()])
    except json.JSONDecodeError as exc:
        print(f"FAIL target is not valid JSON: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if args.json:
        Path(args.json).write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    return 0 if result["ok"] else 1


def count_prose(en_path: str | Path, target_path: str | Path) -> int:
    """How many prose strings a reviewer had to look at.

    Prose = a leaf whose English value is longer than 40 characters, contains a
    space and is not a URL/path/date/id (see is_prose). This is the volume a
    translation review receipt must claim to have covered.
    """
    en = flatten(json.loads(Path(en_path).read_text()))
    tg = flatten(json.loads(Path(target_path).read_text()))
    return sum(1 for k, v in en.items()
               if isinstance(v, str) and len(v.strip()) > 40 and is_prose(v)
               and isinstance(tg.get(k), str) and tg[k].strip() != v.strip())


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
