#!/usr/bin/env python3
"""Audit every SNOMED code in a seed pack against the pinned IPS extract.

The script reads the RF2 SNAPSHOT files in the extract, walks every JSON item
file in the pack, and writes a markdown coverage report. It never invents a
mapping: a code is reported as ``keep`` only when it is present and active in
the extract and its FSN/PT (or an active synonym) denotes the item's term.
Codes that are absent/inactive are ``remove``; codes present but denoting a
different concept are ``map`` (the reviewer must choose the exact IPS concept
or remove the code).

Exit status is 0 only when every code is ``keep``.
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

FSN_TYPE = "900000000000003001"
PT_TYPE = "900000000000013009"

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


def laterality_of(tokens: list[str]) -> str | None:
    if "left" in tokens:
        return "left"
    if "right" in tokens:
        return "right"
    return None


def load_extract(extract: pathlib.Path):
    terminology = extract / "Snapshot" / "Terminology"
    concept_file = next(terminology.glob("sct2_Concept_IPSSnapshot_*.txt"))
    description_file = next(terminology.glob("sct2_Description_IPSSnapshot-en_*.txt"))

    concepts: dict[str, dict] = {}
    with concept_file.open(encoding="utf-8") as handle:
        next(handle)
        for line in handle:
            row = line.rstrip("\n").split("\t")
            if len(row) < 5:
                continue
            concepts[row[0]] = {"active": row[2] == "1", "fsn": None, "pt": None, "terms": []}

    with description_file.open(encoding="utf-8") as handle:
        next(handle)
        for line in handle:
            row = line.rstrip("\n").split("\t")
            if len(row) < 9:
                continue
            concept_id, active, type_id, term = row[4], row[2], row[6], row[7]
            concept = concepts.get(concept_id)
            if concept is None or active != "1":
                continue
            concept["terms"].append(term)
            if type_id == FSN_TYPE:
                concept["fsn"] = term
            elif type_id == PT_TYPE:
                concept["pt"] = term
    return concepts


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


def evaluate(item: dict, concept: dict | None):
    name = item.get("name") or item.get("display") or item.get("label") or item.get("slug") or ""
    if concept is None:
        return "remove", "code is not in the IPS extract", None, None, None, False
    if not concept["active"]:
        return "remove", "code is inactive in the IPS extract", concept["pt"], concept["fsn"], None, False

    item_tokens = normalize_tokens(name, keep_laterality=True)
    item_laterality = laterality_of(item_tokens)
    item_core = normalize_tokens(name)

    concept_tokens: set[str] = set()
    concept_laterality: set[str] = set()
    for term in concept["terms"]:
        concept_tokens.update(normalize_tokens(term))
        lat = laterality_of(normalize_tokens(term, keep_laterality=True))
        if lat:
            concept_laterality.add(lat)

    laterality_ok = not (
        item_laterality
        and concept_laterality
        and item_laterality not in concept_laterality
    )
    term_ok = bool(item_core) and set(item_core).issubset(concept_tokens)

    if laterality_ok and term_ok:
        return "keep", "FSN/PT or active synonym denotes the item term", concept["pt"], concept["fsn"], item_laterality, True
    reason = "code is in IPS but does not match the item term; map to the exact concept or remove"
    return "map", reason, concept["pt"], concept["fsn"], item_laterality, False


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
                        "system": system,
                        "code": code,
                    }
                )
    return rows


def render(rows, concepts, extract: pathlib.Path, pack: pathlib.Path) -> str:
    unique_codes = sorted({row["code"] for row in rows})
    pack_label = pack.name
    try:
        pack_label = pack.relative_to(pack.parents[2]).as_posix()
    except ValueError:
        pass
    outside = [code for code in unique_codes if code not in concepts]
    inactive = [code for code in unique_codes if code in concepts and not concepts[code]["active"]]
    actions = {"keep": 0, "remove": 0, "map": 0}
    detail = []
    for row in rows:
        concept = concepts.get(row["code"])
        action, reason, pt, fsn, _, _ = evaluate(row, concept)
        actions[action] += 1
        detail.append(
            {
                **row,
                "in_ips": "yes" if concept else "no",
                "active": "yes" if concept and concept["active"] else ("no" if concept else "n/a"),
                "pt": pt or "",
                "fsn": fsn or "",
                "action": action,
                "reason": reason,
            }
        )

    lines = [
        "# SNOMED IPS code coverage — 2024-12",
        "",
        "Generated by `scripts/audit_ips.py`. Do not edit by hand.",
        "",
        f"- Extract package: `{extract.name}`",
        f"- Pack: `{pack_label}`",
        f"- IPS concepts loaded: {len(concepts)}",
        f"- Pack SNOMED references: {len(rows)} ({len(unique_codes)} unique codes)",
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
        "`keep` means the code is present, active, and its FSN/PT (or an active",
        "synonym) denotes the item term. `map` means the code is present but",
        "denotes a different concept; the reviewer must choose the exact IPS",
        "concept or remove the code. No target is guessed.",
        "",
        "## Every SNOMED reference",
        "",
        "| File | seed_key | Name | Code | In IPS | Active | PT | FSN | Action | Reason |",
        "|---|---|---|---|:--:|:--:|---|---|---|---|",
    ]
    for row in detail:
        cells = [
            row["file"], row["seed_key"], row["name"], row["code"],
            row["in_ips"], row["active"], row["pt"], row["fsn"], row["action"], row["reason"],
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
    parser.add_argument("extract", type=pathlib.Path, help="unmodified IPS extract root (contains Snapshot/)")
    parser.add_argument("pack", type=pathlib.Path, help="pack directory (contains items/)")
    parser.add_argument("--out", type=pathlib.Path, help="output markdown path")
    args = parser.parse_args(argv)

    extract = args.extract.resolve()
    pack = args.pack.resolve()
    if not (extract / "Snapshot" / "Terminology").is_dir():
        parser.error(f"not an IPS extract: {extract}")
    if not (pack / "items").is_dir():
        parser.error(f"not a pack: {pack}")

    out = args.out
    if out is None:
        repository = pack.parents[2]
        out = repository / "terminology" / "snomed-ips" / "2024-12" / "COVERAGE.md"
    out.parent.mkdir(parents=True, exist_ok=True)

    concepts = load_extract(extract)
    rows = collect(pack)
    report = render(rows, concepts, extract, pack)
    out.write_text(report, encoding="utf-8")

    actions = {"keep": 0, "remove": 0, "map": 0}
    for row in rows:
        action, *_ = evaluate(row, concepts.get(row["code"]))
        actions[action] += 1
    print(f"wrote {out}")
    print(f"references={len(rows)} keep={actions['keep']} map={actions['map']} remove={actions['remove']}")
    return 0 if actions["keep"] == len(rows) and rows else 1


if __name__ == "__main__":
    sys.exit(main())
