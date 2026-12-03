# health-core-catalog

The default **catalog** pack for Health Assistant: the curated reference
catalog generated from the current system catalog (`tenant_id=None`; no tenant
rows) and published as one digest-pinned pack.

- Publisher: `neuronection`
- Pack id: `health-core-catalog`
- Version: `1.0.0`
- Role: `catalog` (system scope, priority 0)
- Licence: `CC-BY-4.0` (our content only; see `NOTICE`)
- Formats: all 12 health item formats (v1)
- Entries: 397 curated entries across 12 item files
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
| `biomarker_states` | 22 | HL7 v3 / SNOMED / custom codes |
| `default_catalog` | 17 | 7 units + 10 LOINC-coded biomarkers |
| `concept_edges` | 129 | edges between our concepts/anatomy/biomarkers/medications |
| `biomarker_panels` | 7 | panel memberships |
| `omb_race_ethnicity` | 24 | 5 races + 2 ethnicities + 17 languages |

## Licensing and attribution

Every third-party code is an **attributed mapping** on a Neuronection-authored
item (`coding_system`/`system` + `code` + `attribution`); the pack never
contains a copied third-party record, extract or hierarchy. Our names,
descriptions, seed keys and relationships remain ours under `CC-BY-4.0`.

- **SNOMED IPS Terminology 2026-11** — CC BY 4.0, attribution
  `SNOMED International`. The unmodified release is a repository lane asset
  (`terminology/snomed-ips/2026-11/`), never a pack item.
- **LOINC** — Regenstrief Institute; 10 biomarker codes. The four former `LP…`
  panel identities are dropped, so no LOINC part code is a concept identity.
- **ICD-10-CM** — CDC/NCHS; all 57 diagnosis entries use `icd10cm` with the CM
  FHIR system `http://hl7.org/fhir/sid/icd-10-cm`.
- **CVX** — CDC; 7 vaccine codes.
- **HL7 v3** — CC0 1.0, courtesy attribution `HL7`; interpretation and
  data-absent-reason states.
- **CDC race/ethnicity** — CDC; OMB race/ethnicity labels and code set.

`third_party[]` in the manifest lists the allowlist-expressible systems
(SNOMED via `CC-BY-4.0`, HL7 v3 via `CC0-1.0`). LOINC, ICD-10-CM, CVX and the
CDC lists carry terms that are not in the family manifest allowlist; they are
recorded in `THIRD-PARTY-NOTICES` rather than forced into a false SPDX value
(see `docs/licensing.md`).

## P1.3 data corrections in this version

- **ICD-10-CM.** The 57 diagnoses are labelled `icd10cm` and carry the CM FHIR
  system. No WHO `icd10` appears in the pack; WHO ICD-10 is an operator
  supplement. `U07.1` (COVID-19) is present in the CM edition.
- **No LOINC part identities.** `concept:lipid-panel`,
  `concept:blood-pressure-panel`, `concept:cbc-panel` and
  `concept:basic-metabolic-panel` keep their own names but no `LP…` code. The
  10 LOINC biomarker codes stay as attributed mappings.
- **Open-ontology gaps.** The rule table recognises NCIt, MONDO, DOID, Uberon
  and MAxO as attributed systems. No open-ontology code is invented; the
  catalog carries none that the source does not already have.
- **Attributed licensed terms.** The four SNOMED biomarker-state displays
  (`Detected`, `Not detected`, `Present`, `Absent`) and the seven specialty
  names carry the IPS `SNOMED International` attribution. Every anatomy item
  and every coded specialty also carries it; descriptions stay our own.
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
- **The two non-`items[]` formats.** `default_catalog` keeps
  `units[]`/`biomarkers[]` and `omb_race_ethnicity` keeps
  `races[]`/`ethnicities[]`/`languages[]` for the app parser, and each also
  carries a canonical `items[]` projection for the repository rule engine. The
  projection is generated from the named collections; see
  `docs/formats/index.md`.

## Pending: IPS extract coverage

The SNOMED IPS Terminology 2026-11 extract is behind SNOMED International's
registration form and is **not downloaded** into the terminology lane yet.
Therefore the code→PT/FSN coverage report (membership of every published code
in the pinned extract) is **pending** and is not fabricated. The pack carries
the existing codes as attributed mappings and does not claim extract
membership. The duplicate `394812008` was resolved from a live International
Edition lookup as described above; all other code→term matches await the pinned
IPS extract. When the owner adds the extract, re-run the repository validator
and record the coverage result in the same change.

## Validate

```bash
node scripts/validate.mjs --repo . --product health
node scripts/validate.mjs --check-checksum --repo .
```

Terminology is a repository lane, never a pack role and never an `items/`
entry. See `NOTICE`, `THIRD-PARTY-NOTICES`,
[`../../../docs/licensing.md`](../../../docs/licensing.md) and the repository
root [`NOTICE`](../../../NOTICE).
