# health-core-catalog

The default **catalog** pack for Health Assistant: the curated reference
catalog generated from the current system catalog (`tenant_id=None`; no tenant
rows) and published as one digest-pinned pack.

- Publisher: `neuronection`
- Pack id: `health-core-catalog`
- Version: `1.1.0`
- Role: `catalog` (system scope, priority 0)
- Licence: `CC-BY-4.0` (our content only; see `NOTICE`)
- Formats: all 12 health item formats (v1)
- Entries: 451 curated entries across 12 item files
- Notices: `NOTICE` and `THIRD-PARTY-NOTICES` (both pinned by the manifest)

The item files live under `items/<format>/<format>.json`; the manifest pins
each sha256 and the root `seed-repo.json` pins the whole-pack digest. The pack
is data only: Health Assistant parses and validates it, stores bytes by digest
and requires an admin to approve the exact digest before apply.

## Contents

| Format | Entries | Notes |
|---|---:|---|
| `concepts` | 46 | taxonomy, specialties, body systems, biomarker classes, panels |
| `diseases` | 57 | ICD-10-CM diagnosis concepts |
| `medications` | 7 | names/descriptions only; no ATC content |
| `vaccines` | 7 | CVX codes as attributed mappings |
| `allergies` | 18 | own-authored allergen catalog |
| `clinical_event_types` | 9 | longitudinal event blueprints |
| `anatomy_structures` | 54 | SNOMED codes as attributed mappings |
| `biomarker_states` | 40 | HL7 v3 / SNOMED / custom codes |
| `default_catalog` | 53 | 20 units + 33 biomarkers (11 LOINC-coded, 22 app-owned `custom`) |
| `concept_edges` | 129 | edges between our concepts/anatomy/biomarkers/medications |
| `biomarker_panels` | 7 | panel memberships |
| `omb_race_ethnicity` | 24 | 5 races + 2 ethnicities + 17 languages |

## Licensing and attribution

Most third-party codes are **attributed mappings** on a Neuronection-authored
item (`coding_system`/`system` + `code` + `attribution`). The `default_catalog`
biomarkers are the exception: the app's `BiomarkerCreate` schema forbids per-item
extras, so they carry `coding_system`/`code` and rely on this pack's
`NOTICE`/`THIRD-PARTY-NOTICES` for the LOINC attribution. The pack never
contains a copied third-party record, extract or hierarchy. Our names,
descriptions, seed keys and relationships remain ours under `CC-BY-4.0`.

- **SNOMED IPS Terminology 2024-12** — CC BY 4.0, attribution
  `SNOMED International`. The unmodified release is a repository lane asset
  (`terminology/snomed-ips/2024-12/`), never a pack item.
- **LOINC** — Regenstrief Institute; 11 biomarker codes. The app's
  `BiomarkerCreate` schema has no per-item attribution field, so the pack-level
  `THIRD-PARTY-NOTICES` carries the LOINC attribution. The four former `LP…`
  panel identities are dropped, so no LOINC part code is a concept identity.
- **ICD-10-CM** — CDC/NCHS; all 57 diagnosis entries use `icd10cm` with the CM
  FHIR system `http://hl7.org/fhir/sid/icd-10-cm`.
- **CVX** — CDC; 7 vaccine codes.
- **HL7 v3** — CC0 1.0, courtesy attribution `HL7`; interpretation and
  data-absent-reason states.
- **CDC race/ethnicity** — CDC; OMB race/ethnicity labels and code set with
  coding system id `cdc-race-ethnicity`.

`third_party[]` in the manifest lists **every** system the pack uses, with that
system's real licence text and `THIRD-PARTY-NOTICES` as the notice reference:
SNOMED (`CC-BY-4.0`), HL7 v3 (`CC0-1.0`), LOINC (`LOINC License`, Regenstrief
Institute), ICD-10-CM (`CMS/NCHS public domain` with the CDC conditions), CVX
(`CDC public domain` with the CDC conditions) and CDC race/ethnicity (`CDC
public domain` with the CDC conditions). The repository gate refuses an item
whose coding system has no `third_party[]` entry. The pack `license` covers our
content only; the third-party terms are never relicensed (see
`docs/licensing.md`).

## P1.3 data corrections in this version

- **ICD-10-CM.** The 57 diagnoses are labelled `icd10cm` and carry the CM FHIR
  system. No WHO `icd10` appears in the pack; WHO ICD-10 is an operator
  supplement. `U07.1` (COVID-19) is present in the CM edition.
- **No LOINC part identities.** `concept:lipid-panel`,
  `concept:blood-pressure-panel`, `concept:cbc-panel` and
  `concept:basic-metabolic-panel` keep their own names but no `LP…` code. The
  11 LOINC biomarker codes stay as attributed mappings.
- **Open-ontology gaps.** The rule table recognises NCIt, MONDO, DOID, Uberon
  and MAxO as attributed systems. No open-ontology code is invented; the
  catalog carries none that the source does not already have.
- **Attributed licensed terms.** The four SNOMED biomarker-state displays
  (`Detected`, `Not detected`, `Present`, `Absent`) and every coded anatomy item
  carry the IPS `SNOMED International` attribution. Descriptions stay our own.
  The five specialty concepts whose codes are not in the IPS extract
  (`Neurology`, `Ophthalmology`, `Gastroenterology`, `Dermatology`,
  `General Practice`) are now uncoded: the specialty names remain our content and
  no code is left behind.
- **Duplicate `394812008`.** The pre-existing catalog used `394812008` on both
  `concept:pulmonology` and `concept:endocrinology`. A live SNOMED CT lookup
  resolves that code to “Dental medicine specialties” (inactive), so it is not
  a pulmonology or endocrinology concept. Both items are left **uncoded**; no
  replacement code is invented and the duplicate is recorded here.
- **No ATC content.** The seven medications carry names/descriptions only.
  There is no ATC group title, hierarchy or drug-level code.
- **Edges only between our concepts.** Every `concept_edges` endpoint resolves
  to a Neuronection-authored concept, anatomy node, biomarker, medication or
  vaccine; no edge targets a licensed concept.
- **The two non-`items[]` formats.** For `default_catalog`, `items[]` is the
  canonical representation (each row tagged `kind: "unit" | "biomarker"`); the
  app-compatible `units[]`/`biomarkers[]` arrays are its projection and the
  repo-owned `scripts/checks/pack-content.mjs` gate refuses any divergence.
  `omb_race_ethnicity` keeps its app collections plus the canonical `items[]`
  projection. See `docs/formats/index.md`.

## 1.1.0 additions: Health Connect types

The Android companion reads Health Connect record classes and emits one bridge
record per field. This version seeds the 18 record classes / 23 emitted fields
from `docs/HEALTH_CONNECT_TYPE_MAP.md` in the app repo so a fresh install maps
every type without a tenant-scoped definition.

A **minor** bump under `docs/versioning.md` (additive items, no shape change).
`min_app_version` stays `0.12.2`: `STATE` biomarkers with an inline
`allowed_states` import have been supported since app `0.10.0`, below the
pack's minimum, so the floor does not move.

- **13 units** — `bpm`, `ms`, `mL/min/kg`, `min`, `kcal`, `m/s`, `W`, `count`,
  `kg`, `kcal/day`, `g`, `L`, `d` (`%` already existed).
- **23 biomarker definitions** — 20 quantity + 3 state. Only
  `resting-heart-rate` carries a LOINC code (`40443-4`); every other row uses
  the app-owned `custom` coding system with an `ha-*` code. No LOINC code is
  invented.
- **3 STATE definitions** — `sleep-stage`, `exercise-session` and
  `menstrual-flow` declare `value_type: "state"` and their `allowed_states`
  inline (the catalogue importer reads `allowed_states` there); they carry no
  unit and no numeric reference ranges.
- **18 state rows** — 4 sleep stages, 11 exercise types, 3 menstrual-flow
  levels, all in `biomarker_states` under the app-owned
  `urn:uuid:health-assistant:custom-state` system (no third-party term).

## IPS extract coverage

The pack is audited against the pinned **SNOMED IPS Terminology 2024-12**
extract (19,697 concepts) in the repository lane. Every SNOMED code was checked
for membership, active status and FSN/PT:

- **37 anatomy codes** were remapped to the IPS concept that denotes the item
  (head, throat, thyroid, heart, lungs, abdomen, kidneys, large intestine, upper
  and lower back, shoulders, arms, hands, elbows, wrists, legs, hips, knees,
  ankles and the seven body systems). Joint items use a
  joint concept: `Elbow joint structure`, `Knee joint structure`, the left/right
  hip joint structures, `Joint structure of wrist region`, `Ankle joint
  structure` and `Shoulder joint structure`. `Abdomen` uses the preferred
  `Abdomen` concept (`818983003`), not `Entire abdomen`.
- **6 codes were removed** because no IPS concept denotes the item: the
  `whole-body` anatomy code and the five specialty codes (`Neurology`,
  `Ophthalmology`, `Gastroenterology`, `Dermatology`, `General Practice`). The
  items and their names/seed keys remain ours; a code is only an attribute.
- **The four biomarker states** (`Detected`, `Not detected`, `Present`,
  `Absent`) were retained with their existing IPS codes and attribution.

The final pack carries **57 SNOMED references (49 unique codes)**. Every code is
present and active in the extract, and the audit's term, class and laterality
checks pass; the matched term and basis are recorded in the generated report.
The audit runs a negative self-test (a joint item on a region concept and an
`Entire abdomen` for `Abdomen` must be `map`; an absent code must be `remove`)
and is also wired into CI. The generated report is
[`terminology/snomed-ips/2024-12/COVERAGE.md`](../../../terminology/snomed-ips/2024-12/COVERAGE.md).
Re-run the audit after any SNOMED change:

```bash
python3 scripts/audit_ips.py \
  /path/to/SnomedCT_IPSTerminologyRelease_PRODUCTION_20241216T120000Z \
  packs/neuronection/health-core-catalog
```

## Validate

```bash
node scripts/validate.mjs --repo . --product health
node scripts/validate.mjs --check-checksum --repo .
```

Terminology is a repository lane, never a pack role and never an `items/`
entry. See `NOTICE`, `THIRD-PARTY-NOTICES`,
[`../../../docs/licensing.md`](../../../docs/licensing.md) and the repository
root [`NOTICE`](../../../NOTICE).
