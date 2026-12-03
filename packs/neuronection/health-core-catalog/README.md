# health-core-catalog

The default **catalog** pack for Health Assistant. This directory is the
validated placeholder created by the repository scaffold (plan 80, P1.5); the
real 412-item catalog, graph edges, panels and vaccine links land in **P1.3**
against the same pack identity and layout.

- Publisher: `neuronection`
- Pack id: `health-core-catalog`
- Role: `catalog` (system, priority 0)
- Licence: `CC-BY-4.0` (our content only; see `NOTICE`)
- Format: `concepts` v1
- Items: one own-authored placeholder concept; no third-party code or term
- Notices: `NOTICE` and `THIRD-PARTY-NOTICES` (both pinned by the manifest)

The item file is `items/concepts/concepts.json`; the manifest pins its sha256
and the root `seed-repo.json` pins the pack digest. The placeholder item exists
only so the repository validates end to end today. **Do not publish this pack
as the health catalog.**

## Why `third_party[]` is present

The manifest declares the third-party terminology the catalog will carry whose
licence is expressible in the family allowlist (`snomed` via the IPS lane under
CC-BY-4.0, `hl7` v3 under CC0). LOINC, ICD-10-CM, CVX and the CDC
race/ethnicity/language lists carry their own licence terms that are **not** in
the pack-manifest allowlist; they are recorded in `THIRD-PARTY-NOTICES` and
enter the pack with P1.3. ATC, UMLS and WHO ICD-10 are not part of the default
catalog at all.

The pack `license` covers Neuronection's own curation only. A third-party code
is an attributed mapping on our item, never a copied terminology record and
never a relicensing.

Terminology is a repository lane (`terminology/snomed-ips/2026-11/`), never a
pack role and never an `items/` entry. See `NOTICE`,
`THIRD-PARTY-NOTICES`, [`../../../docs/licensing.md`](../../../docs/licensing.md)
and the repository root [`NOTICE`](../../../NOTICE).
