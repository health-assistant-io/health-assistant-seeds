#!/usr/bin/env python3
"""Audit every SNOMED code in a seed pack against the pinned IPS extract.

The script reads the RF2 SNAPSHOT files in the extract (concepts, descriptions
and the English language refset), walks every JSON item file in the pack, and
writes a markdown coverage report. It never invents a mapping: a code is
reported as ``keep`` only when it is present and active in the extract and its
preferred PT, FSN or an active synonym denotes the item term and agrees with the
item's ``class_concept_slug``. Codes that are absent/inactive are ``remove``;
codes present but denoting a different concept are ``map`` (the reviewer must
choose the exact IPS concept or remove the code).

A negative self-test runs by default and is also run in CI: a joint item mapped
to a region concept and an ``Entire abdomen`` mapped to ``Abdomen`` must be
``map``, an absent code must be ``remove``, and a correct joint must be
``keep``.
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys
import tempfile

FSN_TYPE = "900000000000003001"
PT_TYPE = "900000000000013009"
PREFERRED = "900000000000548007"
# US English. The language refset has a GB English counterpart
# (900000000000508004); pick one dialect so preferred terms are not collapsed.
US_ENGLISH = "900000000000509007"

# Category words are not removed before the class check; they are only dropped
# for the free-text name/description token match.
STOPWORDS = {
    "of", "the", "and", "or", "a", "an", "structure", "structures", "body",
    "region", "entire", "proper", "left", "right", "bilateral", "unilateral",
    "side", "part", "parts", "system", "systems", "finding", "findings",
    "related", "on", "in", "to", "with",
}

EQUIVALENTS = {
    "absence": "absent",
    "presence": "present",
    "lower": "lumbar",
    "thorax": "chest",
    "thoracic": "chest",
    "nasal": "nose",
    "splenic": "spleen",
    "pancreatic": "pancreas",
    "renal": "kidney",
    "cardiac": "heart",
}

CATEGORY_WORDS = {"joint", "region", "system", "entire", "whole"}


def normalize_tokens(text: str, keep_laterality: bool = False) -> list[str]:
    words = re.sub(r"[^a-z0-9]+", " ", str(text).lower()).split()
    if not keep_laterality:
        words = [w for w in words if w not in {"left", "right"}]
    out = []
    for word in words:
        if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is", "as", "ous")):
            word = word[:-1]
        word = EQUIVALENTS.get(word, word)
        if word in STOPWORDS:
            continue
        out.append(word)
    return out


def category_tokens(text: str) -> set[str]:
    words = set(re.sub(r"[^a-z0-9]+", " ", str(text).lower()).split())
    return words & CATEGORY_WORDS


def laterality_of(tokens: list[str]) -> str | None:
    if "left" in tokens:
        return "left"
    if "right" in tokens:
        return "right"
    return None


def read_tsv(path: pathlib.Path):
    with path.open(encoding="utf-8") as handle:
        header = handle.readline().rstrip("\n").split("\t")
        for line in handle:
            row = line.rstrip("\n").split("\t")
            if len(row) == len(header):
                yield dict(zip(header, row))


def load_extract(extract: pathlib.Path, language_refset: str = US_ENGLISH):
    terminology = extract / "Snapshot" / "Terminology"
    refset_dir = extract / "Snapshot" / "Refset" / "Language"
    concept_file = next(terminology.glob("sct2_Concept_IPSSnapshot_*.txt"))
    description_file = next(terminology.glob("sct2_Description_IPSSnapshot-en_*.txt"))
    language_file = next(refset_dir.glob("der2_cRefset_IPSLanguageSnapshot-en_*.txt"))

    acceptability: dict[str, str] = {}
    for row in read_tsv(language_file):
        if row.get("active") == "1" and row.get("refsetId") == language_refset:
            acceptability[row["referencedComponentId"]] = row["acceptabilityId"]

    concepts: dict[str, dict] = {}
    for row in read_tsv(concept_file):
        concepts[row["id"]] = {
            "active": row.get("active") == "1",
            "fsn": None,
            "pt": None,
            "preferred_pt": None,
            "terms": [],
        }

    for row in read_tsv(description_file):
        if row.get("active") != "1":
            continue
        concept = concepts.get(row["conceptId"])
        if concept is None:
            continue
        entry = {
            "term": row["term"],
            "type": row["typeId"],
            "preferred": acceptability.get(row["id"]) == PREFERRED,
        }
        concept["terms"].append(entry)
        if entry["type"] == FSN_TYPE and concept["fsn"] is None:
            concept["fsn"] = entry["term"]
        if entry["type"] == PT_TYPE:
            if entry["preferred"] and concept["preferred_pt"] is None:
                concept["preferred_pt"] = entry["term"]
            if concept["pt"] is None:
                concept["pt"] = entry["term"]
    return concepts


def ordered_terms(concept: dict):
    terms = concept["terms"]
    preferred_pt = [entry for entry in terms if entry["type"] == PT_TYPE and entry["preferred"]]
    fsn = [entry for entry in terms if entry["type"] == FSN_TYPE]
    other_pt = [entry for entry in terms if entry["type"] == PT_TYPE and not entry["preferred"]]
    synonyms = [entry for entry in terms if entry["type"] not in {PT_TYPE, FSN_TYPE}]
    seen: set[str] = set()
    for entry in [*preferred_pt, *fsn, *other_pt, *synonyms]:
        if entry["term"] in seen:
            continue
        seen.add(entry["term"])
        yield entry


def term_role(entry: dict) -> str:
    if entry["type"] == FSN_TYPE:
        return "FSN"
    if entry["type"] == PT_TYPE:
        return "preferred PT" if entry["preferred"] else "PT"
    return "active synonym"


def concept_marks(concept: dict) -> dict[str, bool]:
    marks = {"joint": False, "region": False, "system": False, "entire": False}
    for entry in concept["terms"]:
        term = entry["term"]
        marks["joint"] |= bool(re.search(r"\b(joint|articulation)\b", term, re.I))
        marks["region"] |= bool(re.search(r"\bregion\b", term, re.I))
        marks["system"] |= bool(re.search(r"\bsystem\b", term, re.I))
        marks["entire"] |= bool(re.search(r"\b(entire|whole)\b", term, re.I))
    return marks


def class_check(item_class: str, description: str, marks: dict[str, bool]):
    # Only joint/system/region have a positive or class-specific rule here.
    # `organ` has none, so callers must not claim an `organ` check ran.
    class_rule_ran = item_class in {"joint", "system", "region"}
    explicit_entire = bool(re.search(r"\b(entire|whole)\b", description, re.I))
    if marks["entire"] and not explicit_entire:
        return False, "concept denotes an entire structure but the item is not the entire structure", class_rule_ran
    if item_class == "joint" and not marks["joint"]:
        return False, "joint item is mapped to a non-joint concept", class_rule_ran
    if item_class == "system" and not marks["system"]:
        return False, "system item is mapped to a non-system concept", class_rule_ran
    if item_class == "region" and marks["joint"] and not marks["region"]:
        return False, "region item is mapped to a joint-only concept", class_rule_ran
    if "joint" in category_tokens(description) and not marks["joint"]:
        return False, "description names a joint but the concept is not a joint", class_rule_ran
    return True, "", class_rule_ran


def term_matches(term: str, item_core: list[str], item_laterality: str | None) -> bool:
    if not item_core:
        return False
    tokens = set(normalize_tokens(term))
    if not set(item_core).issubset(tokens):
        return False
    term_laterality = laterality_of(normalize_tokens(term, keep_laterality=True))
    if item_laterality and term_laterality and item_laterality != term_laterality:
        return False
    return True


def evaluate(row: dict, concept: dict | None) -> dict:
    name = row.get("name") or ""
    item_class = row.get("class") or ""
    description = row.get("description") or ""
    result = {
        "action": "remove",
        "reason": "",
        "pt": "",
        "fallback_pt": "",
        "fsn": "",
        "matched_term": "",
        "match_role": "",
    }
    if concept is None:
        result["reason"] = "code is not in the IPS extract"
        return result
    result["pt"] = concept["preferred_pt"] or ""
    result["fallback_pt"] = concept["pt"] or ""
    result["fsn"] = concept["fsn"] or ""
    if not concept["active"]:
        result["reason"] = "code is inactive in the IPS extract"
        return result

    item_core = normalize_tokens(name)
    item_tokens = normalize_tokens(name, keep_laterality=True)
    item_laterality = laterality_of(item_tokens)
    marks = concept_marks(concept)
    class_ok, class_reason, class_rule_ran = class_check(item_class, f"{name} {description}", marks)
    if not class_ok:
        result["action"] = "map"
        result["reason"] = class_reason
        return result

    concept_laterality: set[str] = set()
    for entry in concept["terms"]:
        lat = laterality_of(normalize_tokens(entry["term"], keep_laterality=True))
        if lat:
            concept_laterality.add(lat)
    if item_laterality and concept_laterality and item_laterality not in concept_laterality:
        result["action"] = "map"
        result["reason"] = f"item is {item_laterality} but the concept has no {item_laterality} term"
        return result

    for entry in ordered_terms(concept):
        if term_matches(entry["term"], item_core, item_laterality):
            result["action"] = "keep"
            result["matched_term"] = entry["term"]
            result["match_role"] = term_role(entry)
            parts = [f"{result['match_role']} matches item name"]
            if class_rule_ran:
                parts.append(f"class '{item_class}' rule ok")
            if item_laterality:
                parts.append(f"laterality {item_laterality} ok")
            result["reason"] = "; ".join(parts)
            return result

    result["action"] = "map"
    result["reason"] = "code is in IPS but no active term matches the item name; map to the exact concept or remove"
    return result


def snomed_references(item: dict):
    """Yield (system, code) pairs that point at SNOMED CT."""
    pairs = []
    for system_field, code_field in (
        ("coding_system", "code"),
        ("standard_system", "code"),
        ("standard_system", "standard_code"),
        ("system", "code"),
    ):
        system, code = item.get(system_field), item.get(code_field)
        if system and code:
            pairs.append((system, code))
    for mapping in item.get("mappings") or []:
        if isinstance(mapping, dict) and mapping.get("system") and mapping.get("code"):
            pairs.append((mapping["system"], mapping["code"]))
    for system, code in pairs:
        marker = f"{system} {code}".lower()
        if "snomed" in marker or "sct" in marker or "http://snomed.info/sct" in marker:
            yield str(system), str(code)


def collect(pack: pathlib.Path):
    rows = []
    for path in sorted(pack.rglob("*.json")):
        if "items" not in path.parts:
            continue
        try:
            document = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if not isinstance(document, dict):
            continue
        for item in document.get("items") or []:
            if not isinstance(item, dict):
                continue
            for system, code in snomed_references(item):
                rows.append(
                    {
                        "file": path.relative_to(pack).as_posix(),
                        "seed_key": item.get("seed_key") or item.get("key") or "",
                        "name": item.get("name") or item.get("display") or item.get("label") or "",
                        "class": item.get("class_concept_slug") or "",
                        "description": item.get("description") or "",
                        "system": system,
                        "code": code,
                    }
                )
    return rows


def evaluate_all(rows, concepts):
    detail = []
    actions = {"keep": 0, "remove": 0, "map": 0}
    for row in rows:
        result = evaluate(row, concepts.get(row["code"]))
        actions[result["action"]] += 1
        concept = concepts.get(row["code"])
        detail.append(
            {
                **row,
                "in_ips": "yes" if concept else "no",
                "active": "yes" if concept and concept["active"] else ("no" if concept else "n/a"),
                **result,
            }
        )
    return detail, actions


def run_self_test(concepts) -> list[str]:
    """Prove the gate rejects class mismatches and absent codes."""
    fixture = {
        "items": [
            {
                "seed_key": "anatomy:test-joint-region",
                "name": "Elbow",
                "class_concept_slug": "joint",
                "description": "The left elbow joint",
                "standard_system": "snomed",
                "standard_code": "127949000",
            },
            {
                "seed_key": "anatomy:test-abdomen-entire",
                "name": "Abdomen",
                "class_concept_slug": "region",
                "description": "The part of the body between the chest and pelvis",
                "standard_system": "snomed",
                "standard_code": "302553009",
            },
            {
                "seed_key": "anatomy:test-absent",
                "name": "Heart",
                "class_concept_slug": "organ",
                "description": "The muscular organ that pumps blood",
                "standard_system": "snomed",
                "standard_code": "999999999",
            },
            {
                "seed_key": "anatomy:test-joint-ok",
                "name": "Elbow",
                "class_concept_slug": "joint",
                "description": "The left elbow joint",
                "standard_system": "snomed",
                "standard_code": "16953009",
            },
            {
                "seed_key": "anatomy:test-abdomen-ok",
                "name": "Abdomen",
                "class_concept_slug": "region",
                "description": "The part of the body between the chest and pelvis",
                "standard_system": "snomed",
                "standard_code": "818983003",
            },
        ]
    }
    findings = []
    with tempfile.TemporaryDirectory(prefix="audit-ips-") as tmp:
        pack = pathlib.Path(tmp)
        item_dir = pack / "items" / "test"
        item_dir.mkdir(parents=True)
        (item_dir / "test.json").write_text(json.dumps(fixture), encoding="utf-8")
        rows = collect(pack)
    for row in rows:
        action = evaluate(row, concepts.get(row["code"]))["action"]
        expected = {
            "anatomy:test-joint-region": "map",
            "anatomy:test-abdomen-entire": "map",
            "anatomy:test-absent": "remove",
            "anatomy:test-joint-ok": "keep",
            "anatomy:test-abdomen-ok": "keep",
        }[row["seed_key"]]
        if action != expected:
            findings.append(f"{row['seed_key']}: expected {expected}, got {action}")
    return findings


def render(rows, concepts, extract: pathlib.Path, pack: pathlib.Path, self_test: str) -> str:
    unique_codes = sorted({row["code"] for row in rows})
    pack_label = pack.name
    try:
        pack_label = pack.relative_to(pack.parents[2]).as_posix()
    except ValueError:
        pass
    outside = [code for code in unique_codes if code not in concepts]
    inactive = [code for code in unique_codes if code in concepts and not concepts[code]["active"]]
    detail, actions = evaluate_all(rows, concepts)

    lines = [
        "# SNOMED IPS code coverage — 2024-12",
        "",
        "Generated by `scripts/audit_ips.py`. Do not edit by hand.",
        "",
        f"- Extract package: `{extract.name}`",
        f"- Pack: `{pack_label}`",
        f"- IPS concepts loaded: {len(concepts)}",
        f"- Pack SNOMED references: {len(rows)} ({len(unique_codes)} unique codes)",
        f"- Negative self-test: {self_test}",
        "",
        "## Summary",
        "",
        "| Result | Count |",
        "|---|---:|",
        f"| References outside the IPS extract | {len(outside)} |",
        f"| References to inactive IPS concepts | {len(inactive)} |",
        f"| `keep` | {actions['keep']} |",
        f"| `map` | {actions['map']} |",
        f"| `remove` | {actions['remove']} |",
        "",
        "Method: **Preferred PT** is the description marked preferred in the US",
        "English language refset (`900000000000509007`); **Fallback PT** is the",
        "first active PT when no preferred term exists in that dialect. The match",
        "order is preferred PT, FSN, acceptable PT, active synonym. `keep` requires",
        "all item-name content tokens in the matched term, a lateral match, and the",
        "class rules that actually exist: a `joint` item needs a joint concept, a",
        "`system` item needs a system concept, a `region` item rejects a joint-only",
        "concept, and an `entire` concept is rejected unless the item is explicitly",
        "the entire structure. `organ` has no positive rule and is not asserted.",
        "`map` means the code is present but fails those checks; the reviewer must",
        "choose the exact IPS concept or remove the code. No target is guessed.",
        "The negative self-test proves a joint/region mismatch and an",
        "`Entire abdomen` for `Abdomen` are `map` and an absent code is `remove`.",
        "",
        "## Known report findings",
        "",
        "- `anatomy:mouth` (class `organ`) maps to `123851003` “Mouth region",
        "  structure”. This is a pre-existing mapping; the audit has no positive",
        "  `organ` class rule, so it is not asserted as class-correct and is left",
        "  unchanged without owner approval.",
        "",
        "## Every SNOMED reference",
        "",
        "| File | seed_key | Name | Class | Code | In IPS | Active | Preferred PT (en-US) | Fallback PT | FSN | Matched term | Action | Basis |",
        "|---|---|---|---|---|:--:|:--:|---|---|---|---|---|---|",
    ]
    for row in detail:
        cells = [
            row["file"], row["seed_key"], row["name"], row["class"], row["code"],
            row["in_ips"], row["active"], row["pt"], row["fallback_pt"], row["fsn"],
            row["matched_term"], row["action"], row["reason"],
        ]
        escaped = [str(cell).replace("|", "\\|").replace("\n", " ") for cell in cells]
        lines.append("| " + " | ".join(escaped) + " |")

    if outside:
        lines += ["", "## Codes outside the extract", ""]
        lines += [f"- `{code}`" for code in outside]
    if inactive:
        lines += ["", "## Inactive codes", ""]
        lines += [f"- `{code}`" for code in inactive]

    lines.append("")
    return "\n".join(lines)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extract", nargs="?", type=pathlib.Path, help="unmodified IPS extract root (contains Snapshot/)")
    parser.add_argument("pack", nargs="?", type=pathlib.Path, help="pack directory (contains items/)")
    parser.add_argument("--out", type=pathlib.Path, help="output markdown path")
    parser.add_argument("--no-self-test", action="store_true", help="skip the negative fixture")
    parser.add_argument(
        "--language-refset",
        default=US_ENGLISH,
        help=f"language refset id for preferred terms (default: US English {US_ENGLISH})",
    )
    args = parser.parse_args(argv)

    repository = pathlib.Path(__file__).resolve().parents[1]
    extract_arg = args.extract or repository / "terminology" / "snomed-ips" / "2024-12"
    pack_arg = args.pack or repository / "packs" / "neuronection" / "health-core-catalog"
    extract = extract_arg.resolve()
    pack = pack_arg.resolve()
    if not (extract / "Snapshot" / "Terminology").is_dir():
        parser.error(f"not an IPS extract: {extract}")
    if not (pack / "items").is_dir():
        parser.error(f"not a pack: {pack}")

    out = args.out
    if out is None:
        out = repository / "terminology" / "snomed-ips" / "2024-12" / "COVERAGE.md"
    out.parent.mkdir(parents=True, exist_ok=True)

    concepts = load_extract(extract, args.language_refset)
    self_test = "skipped"
    if not args.no_self_test:
        findings = run_self_test(concepts)
        if findings:
            for finding in findings:
                print(f"self-test: {finding}", file=sys.stderr)
            return 2
        self_test = "passed"

    rows = collect(pack)
    report = render(rows, concepts, extract, pack, self_test)
    out.write_text(report, encoding="utf-8")

    detail, actions = evaluate_all(rows, concepts)
    print(f"wrote {out}")
    print(f"self-test={self_test} references={len(rows)} keep={actions['keep']} map={actions['map']} remove={actions['remove']}")
    return 0 if actions["keep"] == len(rows) and rows else 1


if __name__ == "__main__":
    sys.exit(main())
