#!/usr/bin/env python3
"""The ONE translation-review gate. Every entry point imports this module.

WHY this module exists (owner directive, 2026-11-23: "已把这一能力边界修正进验收文档，
检查器代码尚未统一，不能说已修好。请确保修好"):

Two checkers used to disagree about the same receipt.

  * `check_translation_review.py` (standalone) checked only structure: a receipt
    exists, the hash matches, the verdict is `pass`, every finding has a status.
    It ACCEPTED a receipt that covered 169 of 205 prose strings, and it could
    not tell a same-session second pass from a real reviewer.

  * `check_multilingual_release.py` (full gate) checked coverage
    (`strings_reviewed` vs the dictionary's own prose count) but its
    independence test was only the literal word "translator", so a receipt
    naming `same-agent:... (not independent)` passed.

That gap is why a single green light could not be trusted. The rules now live
here once, and both entry points call the same functions, so they cannot drift:

  1. a receipt exists for every locale whose copy is translated
  2. `dict_sha256` equals the current file hash
  3. `verdict` is `pass`
  4. every finding is `applied` or `dismissed` WITH a reason
  5. `strings_reviewed` covers the prose strings the receipt claims to cover
     (whole file for an unscoped receipt; the scope for a scoped one)
  6. the reviewer is INDEPENDENT — it must not name a same-session pass and
     must identify a different executor (a delegation id, a subagent id, or an
     explicit "independent" marker). A receipt that says "not independent" in
     its own text is rejected.
  7. when a review history exists, every English key whose text changed since
     the previous recorded review must be inside the receipt's `scope`

Usage:
  python3 translation_review_gate.py --dict-dir <messages dir> \
      --review-dir <docs/translation-review> --locales ko,fr
  python3 translation_review_gate.py ... --record   # append the history entry
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

# ---------------------------------------------------------------- reviewer rules

# Text that says the review was not independent. Matched case-insensitively.
BAD_REVIEWER_RE = re.compile(
    r"second[- _]?pass"
    r"|same[- _]?session"
    r"|same[- _]?agent"
    r"|same[- _]?executor"
    r"|this session"
    r"|luban[- _]?session"
    r"|self[- _]?review"
    r"|not independent"
    r"|non[- _]?independent"
    r"|不独立"
    r"|同执行者"
    r"|同一执行者"
    r"|翻译者本人",
    re.IGNORECASE,
)

# Evidence that a DIFFERENT executor did the review. A receipt must carry one
# of these; a bare name is not proof of independence. Any subagent id counts,
# because a subagent IS a different executor — the rule targets a same-session
# second pass, not a named reviewer.
INDEPENDENT_MARKER_RE = re.compile(
    r"deleg_[a-z0-9]+"      # a Hermes delegation id
    r"|\bsa-[0-9a-f]{4,}"   # a Hermes subagent id
    r"|\bsubagent\b"
    r"|independent[-_ ]?subagent"
    r"|\bindependent\b",
    re.IGNORECASE,
)


def reviewer_problems(locale: str, reviewer: str) -> list[str]:
    """Return the independence problems for one receipt's reviewer string."""
    problems: list[str] = []
    text = str(reviewer or "").strip()
    if not text:
        return [f"{locale}: receipt has no reviewer"]
    if BAD_REVIEWER_RE.search(text):
        problems.append(
            f"{locale}: reviewer is not independent ({text[:120]}) — a same-session "
            "or self-review pass proves nothing; dispatch a separate reviewer")
        return problems
    if not INDEPENDENT_MARKER_RE.search(text):
        problems.append(
            f"{locale}: reviewer does not identify an independent executor ({text[:120]}) — "
            "use a delegation id (deleg_...), a subagent id (sa-...) or an explicit "
            "'independent' marker")
    return problems


SOURCE_ISSUE_FIELDS = ("unresolved", "source_issues", "unresolved_source_issues")


def source_issue_problems(locale: str, document: dict) -> list[str]:
    """An out-of-scope source flag still blocks release; never strip it away."""
    problems = []
    for field in SOURCE_ISSUE_FIELDS:
        if field not in document:
            continue
        issues = document[field]
        if not isinstance(issues, list):
            problems.append(f"{locale}: {field} must be an array")
            continue
        for i, issue in enumerate(issues):
            closed = (field != "unresolved" and isinstance(issue, dict)
                      and issue.get("status") in {"resolved", "applied", "dismissed"}
                      and bool(str(issue.get("reason") or issue.get("resolution") or "").strip()))
            if not closed:
                problems.append(f"{locale}: {field}[{i}] is unresolved — reconcile the source before release")
    return problems


def identity_problems(locale: str, document: dict) -> list[str]:
    problems = reviewer_problems(locale, str(document.get("reviewer") or ""))
    translator = str(document.get("translator") or "").strip().lower()
    reviewer = str(document.get("reviewer") or "").strip().lower()
    if translator and reviewer and translator == reviewer:
        problems.append(f"{locale}: receipt names the same identity as translator and reviewer")
    if document.get("same_executor"):
        problems.append(f"{locale}: receipt declares same_executor=true — the review was not independent")
    return problems


# ---------------------------------------------------------------- dictionary side


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def flatten(obj, prefix: str = "") -> dict[str, str]:
    out: dict[str, str] = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            out.update(flatten(v, f"{prefix}.{k}" if prefix else k))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            out.update(flatten(v, f"{prefix}[{i}]"))
    elif isinstance(obj, str):
        out[prefix] = obj
    return out


def prose_keys(en_path: Path, target_path: Path) -> list[str]:
    """The prose strings a reviewer had to look at, in the target file.

    The definition comes from `check_locale_dict.py`, so the coverage number in
    a receipt means the SAME thing to the standalone checker and to the full
    multilingual gate. Two checkers that each had their own "prose" definition
    produced two different denominators, which is how a receipt could look
    complete to one and short to the other.
    """
    import check_locale_dict as _dict
    en = flatten(json.loads(Path(en_path).read_text(encoding="utf-8")))
    tg = flatten(json.loads(Path(target_path).read_text(encoding="utf-8")))
    return [k for k, v in en.items()
            if isinstance(v, str) and len(v.strip()) > 40 and _dict.is_prose(v)
            and isinstance(tg.get(k), str) and tg[k].strip() != v.strip()]


def prose_count(en_path: Path, target_path: Path) -> int:
    return len(prose_keys(en_path, target_path))


# ---------------------------------------------------------------- scope / history


def covers(scope: list[str], key: str) -> bool:
    for entry in scope:
        e = str(entry).strip()
        if not e:
            continue
        if e == "*" or e == key:
            return True
        if e.endswith("/") and key.startswith(e):
            return True
        if key.startswith(e + ".") or key.startswith(e + "["):
            return True
    return False


def en_snapshot(dict_dir: Path) -> dict[str, str]:
    """key -> sha256 of its English text, for every English string."""
    en_path = dict_dir / "en.json"
    if not en_path.exists():
        return {}
    try:
        flat = flatten(json.loads(en_path.read_text(encoding="utf-8")))
    except json.JSONDecodeError:
        return {}
    return {k: hashlib.sha256(v.encode("utf-8")).hexdigest()
            for k, v in flat.items() if k != "_status"}


def changed_since(review_dir: Path, locale: str,
                  snapshot: dict[str, str]) -> tuple[dict[str, str] | None, list[str]]:
    """(previous snapshot, keys whose English text changed since it)."""
    hist = review_dir / f"{locale}.history.jsonl"
    if not hist.exists():
        return None, []
    prev: dict[str, str] | None = None
    for line in hist.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(row.get("en_keys"), dict):
            prev = row["en_keys"]
    if prev is None:
        return None, []
    changed = [k for k, h in snapshot.items() if prev.get(k) != h]
    changed += [k for k in prev if k not in snapshot]
    return prev, sorted(set(changed))


def record_history(review_dir: Path, locale: str, dict_dir: Path) -> int:
    """Append the current receipt + English snapshot to the locale's history."""
    receipt = review_dir / f"{locale}.json"
    if not receipt.exists():
        print(f"FAIL {locale}: no receipt to record at {receipt}")
        return 1
    try:
        rec = json.loads(receipt.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        print(f"FAIL {locale}: receipt is not valid JSON")
        return 1
    entry = {
        "locale": locale,
        "reviewed_at": rec.get("reviewed_at"),
        "reviewer": rec.get("reviewer"),
        "dict_sha256": rec.get("dict_sha256"),
        "scope": rec.get("scope") or ["*"],
        "strings_reviewed": rec.get("strings_reviewed"),
        "en_keys": en_snapshot(dict_dir),
    }
    hist = review_dir / f"{locale}.history.jsonl"
    with hist.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(entry, ensure_ascii=False, sort_keys=True) + "\n")
    print(f"recorded {locale}: {len(entry['en_keys'])} English keys, "
          f"scope {entry['scope']}")
    return 0


# ---------------------------------------------------------------- the gate


def looks_translated(dict_path: Path) -> bool:
    """True when the long strings are no longer the English source text.

    An untranslated scaffold is byte-identical to English, so ~100% of its long
    strings match; a translated file keeps only proper nouns and code strings.
    """
    en_path = dict_path.parent / "en.json"
    if not en_path.exists():
        return False
    try:
        en = flatten(json.loads(en_path.read_text(encoding="utf-8")))
        tg = flatten(json.loads(dict_path.read_text(encoding="utf-8")))
    except json.JSONDecodeError:
        return False
    long_keys = [k for k, v in en.items()
                 if isinstance(v, str) and len(v.strip()) > 40 and " " in v]
    if not long_keys:
        return False
    same = sum(1 for k in long_keys if str(tg.get(k, "")).strip() == en[k].strip())
    return same / len(long_keys) < 0.7


def check_locale(locale: str, dict_dir: Path, review_dir: Path) -> tuple[list[str], str]:
    """Check one locale's receipt. Returns (problems, workload line)."""
    problems: list[str] = []
    dict_path = dict_dir / f"{locale}.json"
    if not dict_path.exists():
        return [f"{locale}: dictionary missing at {dict_path}"], ""
    try:
        meta = json.loads(dict_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return [f"{locale}: dictionary is not valid JSON"], ""

    status = meta.get("_status")
    if status != "translated" and not looks_translated(dict_path):
        return [], f"{locale}: untranslated scaffold, no receipt required"

    receipt_path = review_dir / f"{locale}.json"
    if not receipt_path.exists():
        return [f"{locale}: translated but no review receipt at {receipt_path}"], ""
    try:
        rec = json.loads(receipt_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return [f"{locale}: review receipt is not valid JSON"], ""

    want = sha256(dict_path)
    if rec.get("dict_sha256") != want:
        problems.append(
            f"{locale}: receipt is for a different dictionary "
            f"(receipt {str(rec.get('dict_sha256'))[:12]}…, file {want[:12]}…) — "
            "the translation changed after review, so the review must be redone")
    if rec.get("verdict") != "pass":
        problems.append(f"{locale}: verdict is {rec.get('verdict')!r}, expected 'pass'")

    problems.extend(identity_problems(locale, rec))
    problems.extend(source_issue_problems(locale, rec))

    findings = rec.get("findings")
    if not isinstance(findings, list):
        problems.append(f"{locale}: receipt has no findings list (an empty list is required)")
    else:
        for i, f in enumerate(findings):
            st = f.get("status")
            if st == "applied":
                continue
            if st == "dismissed":
                if not str(f.get("reason") or "").strip():
                    problems.append(f"{locale}: finding[{i}] dismissed without a reason")
                continue
            problems.append(f"{locale}: finding[{i}] status is {st!r}, expected applied/dismissed")

    scope = rec.get("scope")
    scoped = isinstance(scope, list) and bool(scope) and scope != ["*"]
    if scoped:
        # A scope that names EVERY translated string is full coverage, not a
        # narrow slice: it needs no history and is judged like an unscoped
        # receipt. This also removes a bootstrap deadlock measured on
        # survive-your-ideas 2026-11-24 - a first full-coverage receipt could
        # not be validated because no history existed, while --record refused
        # to create the history because validation had failed.
        try:
            all_prose = prose_keys(dict_dir / "en.json", dict_path)
        except Exception:
            all_prose = []
        if all_prose and all(covers(scope, k) for k in all_prose):
            scoped = False
    prev, changed = changed_since(review_dir, locale, en_snapshot(dict_dir))
    if scoped:
        if prev is None:
            problems.append(
                f"{locale}: receipt claims a narrow scope {scope} but there is no "
                "review history — run --record once so the next change can be scoped")
        else:
            uncovered = [k for k in changed if not covers(scope, k)]
            if uncovered:
                problems.append(
                    f"{locale}: receipt scope {scope} does not cover "
                    f"{len(uncovered)} changed key(s): {uncovered[:5]}")
            matched = [k for k in en_snapshot(dict_dir) if covers(scope, k)]
            required = len([k for k in changed if covers(scope, k)]) if changed else len(matched)
            if not matched:
                problems.append(f"{locale}: receipt scope matches no dictionary keys")
            reviewed = rec.get("strings_reviewed")
            if type(reviewed) is not int:
                problems.append(f"{locale}: strings_reviewed must be an integer count, not {reviewed!r}")
            else:
                # `strings_reviewed` is the volume the reviewer actually read,
                # so it must EQUAL the number of strings the scope names. The
                # changed-key check above only fires when the English text
                # changed; without this, a receipt that silently drops one of
                # its own reviewed paths still passes, because shrinking the
                # scope shrinks the count it is compared against.
                en_keys = en_snapshot(dict_dir)
                exact = [e for e in scope if e in en_keys]
                prefixes = [e for e in scope if e not in en_keys]
                if exact and not prefixes:
                    required = len(exact)
                    if reviewed != required:
                        problems.append(
                            f"{locale}: strings_reviewed={reviewed} but the scope declares "
                            f"{required} key path(s) — the receipt must state the volume it "
                            f"actually read")
                elif reviewed < required:
                    problems.append(
                        f"{locale}: strings_reviewed={reviewed} but the scope contains "
                        f"{required} review unit(s)")
        workload = (f"{locale}: scoped review {scope}, {len(changed)} key(s) changed "
                    f"since the last recorded review, {len(findings)} findings")
    else:
        prose = prose_count(dict_dir / "en.json", dict_path)
        reviewed = rec.get("strings_reviewed")
        if type(reviewed) is not int:
            problems.append(
                f"{locale}: receipt has no strings_reviewed count — a receipt that "
                "does not state the volume it covered is a rubber stamp")
        elif reviewed < prose:
            problems.append(
                f"{locale}: strings_reviewed={reviewed} but the file has {prose} prose "
                "strings — the receipt does not cover the dictionary")
        workload = (f"{locale}: reviewed {reviewed}/{prose} prose strings, "
                    f"{len(findings)} findings")
    return problems, workload


def main(argv: list[str]) -> int:
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--dict-dir", required=True)
    ap.add_argument("--review-dir", required=True)
    ap.add_argument("--locales", required=True)
    ap.add_argument("--record", action="store_true")
    args = ap.parse_args(argv)

    dict_dir = Path(args.dict_dir)
    review_dir = Path(args.review_dir)
    locales = [x.strip() for x in args.locales.split(",") if x.strip()]

    problems: list[str] = []
    workload: list[str] = []
    for locale in locales:
        p, w = check_locale(locale, dict_dir, review_dir)
        problems.extend(p)
        if w:
            workload.append(w)
    for line in workload:
        print("  ", line)
    for p in problems:
        print("FAIL", p)
    print(f"translation-review: {len(locales)} locale(s) checked, {len(problems)} problem(s)")
    if args.record:
        # A missing review history is the ONE problem that recording exists to
        # fix, so it must not block the record it is asking for. Any other
        # problem still refuses the write.
        blocking = [p for p in problems if "no review history" not in p]
        if blocking:
            print("FAIL review history not recorded because receipt validation failed")
            return 1
        if problems:
            print("NOTE recording the baseline history that the receipt asked for")
        rc = 0
        for locale in locales:
            rc |= record_history(review_dir, locale, dict_dir)
        return rc
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main(__import__("sys").argv[1:]))
