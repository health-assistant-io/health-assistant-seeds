# Neuronection Health Assistant Seeds

The **official seed repository** for Health Assistant: versioned, digest-pinned
seed packs that an instance installs through the admin Sources flow. A Health
Assistant instance adds this repository by URL and pins a release tag; the app
verifies the pack digest and an admin approves the exact digest before anything
is applied. Boot never fetches, and no repository action can auto-apply content.

The **packs** are data only. This repository also carries the validator, the
terminology lane, CI and docs as tooling; Health Assistant never executes
repository content.

> **Status: catalog content (plan 80, P1.3).** `health-core-catalog` v1.1.0 is
> the real 451-entry catalog generated from the current system seed tree: all 12
> health formats, graph edges, panels, vaccine links and the OMB pass-through.
> It carries the IPS 2024-12 attribution for SNOMED terms; the pinned IPS
> extract is checked in and the code→PT/FSN coverage report is recorded in
> `terminology/snomed-ips/2024-12/COVERAGE.md`.
>
> The SNOMED IPS Terminology lane is pinned to **release 2024-12** (CC BY 4.0).
> The unmodified extract is present in the lane; the audit checks every code for
> membership, active status, preferred PT/FSN, class and laterality, and records
> the matched term in `terminology/snomed-ips/2024-12/COVERAGE.md`.

## Packs

| Pack | Version | Role | Formats | Licence | Items |
|---|---|---|---|---|---|
| `health-core-catalog` | 1.1.0 | `catalog` | all 12 health formats (v1) | CC-BY-4.0 | 451 curated entries |

The pack lives at `packs/neuronection/health-core-catalog/`; the root index is
`seed-repo.json`.

## Terminology lane

`terminology/snomed-ips/2024-12/` pins the SNOMED International Patient Summary
(IPS) Terminology release used at publish time to build and verify attributed
SNOMED codes and terms. It is a **repository lane asset**, never a pack role and
never an `items/` entry, and it never creates rows in Health Assistant. The
generated code coverage report is
[`COVERAGE.md`](terminology/snomed-ips/2024-12/COVERAGE.md). See
[`terminology/snomed-ips/2024-12/README.md`](terminology/snomed-ips/2024-12/README.md).

## Add it to Health Assistant

1. **Settings → Tools → Sources → Add provider → Git repository**.
2. Repository URL: this repository.
3. Ref: a release tag (not `main`).
4. Subpath: `packs/neuronection/health-core-catalog` (or use the index to pick a
   pack).
5. Review the pending version diff and **approve the exact digest**.

The app stores bytes by digest. A pack is `pending` until an admin approves that
exact digest; nothing is applied automatically.

## Repository contract

The normative contract is [`docs/repo-contract.md`](docs/repo-contract.md). In
short:

- `seed-repo.json` — discovery index (publisher, packs, paths, versions, roles,
  digests).
- `packs/<publisher>/<pack>/manifest.json` — family seed-pack manifest; pins
  every item file and every `NOTICE*` that must travel with the pack.
- `packs/<publisher>/<pack>/items/<format>/…` — item envelopes (`format` +
  `format_version`).
- `packs/<publisher>/<pack>/THIRD-PARTY-NOTICES` — per-system terms; the
  manifest `third_party[]` declares every system the items use and the gate
  refuses an undeclared one.
- `terminology/` — the pinned terminology lane (not a pack).
- `scripts/validate.mjs` — repo-level validation (no network).
- `rules/health.json` — the per-product item format rules (synced; never edit).
- `scripts/checks/pack-content.mjs` + `pack-content.rules.json` — repo-owned
  third-party coverage and one-shape `default_catalog` gates (not synced).

The layout is versioned on three axes — repo `schemaVersion`, pack
`schema_version`, item `format_version` — so new formats are additive.

## Formats

| Format | Status |
|---|---|
| `concepts` | v1 — 46 entries |
| `diseases` | v1 — 57 ICD-10-CM entries |
| `medications` | v1 — 7 entries (no ATC) |
| `vaccines` | v1 — 7 CVX-coded entries |
| `allergies` | v1 — 18 entries |
| `clinical_event_types` | v1 — 9 entries |
| `anatomy_structures` | v1 — 54 entries |
| `concept_edges` | v1 — 129 edges between our concepts |
| `biomarker_states` | v1 — 40 states |
| `biomarker_panels` | v1 — 7 panel memberships |
| `default_catalog` | v1 — 20 units + 33 biomarkers |
| `omb_race_ethnicity` | v1 — OMB pass-through (5 races, 2 ethnicities, 17 languages) |

Per-format docs are being completed in P1.4; the rule table in
`rules/health.json` is the current authority for keys and seed-key prefixes; see
[`docs/formats/index.md`](docs/formats/index.md). `default_catalog` keeps
`items[]` canonical; the repo-owned `pack-content.rules.json` projects the app's
`units[]`/`biomarkers[]` and the gate refuses any divergence.
`omb_race_ethnicity` carries the app's named collections plus a canonical
`items[]` projection.

## Licensing

Our curation is **CC-BY-4.0** (`LICENSE-DATA`); the repository's docs and
tooling are **Apache-2.0** (`LICENSE-CODE`). The pack `license` covers our
content only and never relicenses third-party terminology.

Terminology is **IPS-first**: SNOMED IPS Terminology 2024-12 under CC BY 4.0
(with attribution); open ontologies fill gaps. The default catalog ships our
content plus LOINC, ICD-10-CM, CVX, HL7 v3 and the CDC race/ethnicity/language
lists as codes with attribution; LOINC `default_catalog` biomarker attribution is
carried by the pack notice, not a per-item field. It ships **no ATC** content, no
UMLS, no GPS
extract and no WHO ICD-10. See [`docs/licensing.md`](docs/licensing.md) and
[`NOTICE`](NOTICE).

## Validate

```bash
node scripts/validate.mjs --repo . --product health
node scripts/validate.mjs --check-checksum --repo .
```

CI runs both, plus gitleaks. The validator is vendored from the family contract
and must not be edited in this repository; change `dev/contracts/seed-repo/`
and re-run the sync.

## Contributing

A new pack or a data correction is a pull request; CI validates the index,
manifests, envelopes, item digests, pack digest, rules, licence and forbidden
files. Releases are immutable tags. See [`CONTRIBUTING.md`](CONTRIBUTING.md),
[`GOVERNANCE.md`](GOVERNANCE.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

Report security issues privately via [`SECURITY.md`](SECURITY.md) — never in a
public issue.

## Security

No code, secrets, binaries, images or external image URLs in packs. The app
re-validates everything, stores bytes by digest and requires admin approval; a
repository action can never auto-apply content. See
[`docs/security.md`](docs/security.md).
