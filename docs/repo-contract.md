# Health Assistant Seed Repository Contract — v1

**Status:** v1 (ADR-0078, plan 80), stable-by-design
**Applies to:** `health-assistant-io/health-assistant-seeds` and any third-party
seed repository a Health Assistant instance can add.
**Normative words:** MUST / MUST NOT / SHOULD per RFC 2119.

This document is the contract for a **seed repository**: a git repository (or an
HTTPS mirror serving the same tree) that publishes versioned, digest-pinned seed
packs for Health Assistant. The app treats every repository as **untrusted
data**: it parses, validates, stores bytes by digest, and requires an admin to
approve the exact digest before apply. No code from a repository is executed.

The family core (index, manifest, digest, derivation, rules engine) is
implemented once in `dev/contracts/seed-repo/` and vendored here under
`schema/`, `scripts/lib/`, `scripts/validate.mjs` and `rules/health.json`. Those
files are **never edited in this repository**; change the canonical and re-run
`dev/scripts/sync-seed-pack-contract.sh`. `scripts/validator.checksum.json` is
the local tripwire.

The layout is three-level versioned so future formats do not force a breaking
repo change:

| Level | Field | Owner | Change rule |
|---|---|---|---|
| Repository layout | `seed-repo.json` → `schemaVersion` (integer) | This contract | Breaking layout changes bump it; the app refuses unknown majors |
| Pack envelope | `manifest.json` → `schema_version` (`"1.0"`) | Family seed-pack contract (ADR-0056) | New pack format = new major; app refuses unknown |
| Item format | item envelope → `format` + `format_version` | `rules/health.json` + the app adapter | New format = new key/version; unknown formats are stored but not applied |
| Pack content | `manifest.json` → `version` | Publisher | Semver content change |

---

## 1. Repository layout

```text
/
├── README.md
├── CONTRIBUTING.md
├── GOVERNANCE.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── LICENSE                 # repository docs/tooling (Apache-2.0)
├── LICENSE-CODE            # Apache-2.0
├── LICENSE-DATA            # default pack licence (CC-BY-4.0)
├── LICENSES/
│   ├── Apache-2.0.txt      # full Apache-2.0 text
│   └── CC-BY-4.0.txt       # full CC BY 4.0 text
├── NOTICE                  # repository-level attribution
├── seed-repo.json          # REQUIRED root index (discovery + digests)
├── docs/
│   ├── repo-contract.md
│   ├── creating-a-seed-repo.md
│   ├── versioning.md
│   ├── licensing.md
│   ├── security.md
│   └── formats/index.md
├── schema/                 # synced: index, item envelope, rules schemas
├── scripts/
│   ├── lib/                # synced core (canonical/digest/rules/repo)
│   ├── validate.mjs        # synced ring-1/2 runner (no network)
│   └── validator.checksum.json
├── rules/
│   └── health.json         # synced per-product rule table
├── terminology/
│   └── snomed-ips/2024-12/ # pinned IPS lane (not a pack)
└── packs/
    └── <publisher>/<pack>/
        ├── manifest.json   # REQUIRED family seed-pack manifest
        ├── README.md
        ├── NOTICE          # REQUIRED if it carries third-party content
        ├── THIRD-PARTY-NOTICES
        ├── CHANGELOG.md
        └── items/
            └── <format>/<name>.json
```

Rules:

- `packs/<publisher>/<pack>/` is the only place a pack may live. `<publisher>`
  and `<pack>` are kebab-case (`^[a-z][a-z0-9-]{1,63}$`).
- A repository MAY contain one or many packs. A single-pack repository still
  ships a root `seed-repo.json`.
- `items/` is namespaced by format (`items/concepts/…`,
  `items/biomarker_states/…`). This keeps a future format additive.
- No symlinks, binaries, images, executables, dotfiles or secret material in
  `packs/`. The validator refuses them; the app's pack loader refuses the same.
- `README.md`, `NOTICE`, `LICENSE`, `CHANGELOG.md` are package documentation,
  not item bytes. A pack archive sent to the app contains `manifest.json` +
  `items/**.json` + the pinned notices.
- `terminology/` is a repository lane, NOT a pack. It is never installed and
  never enters `items/`.

---

## 2. Root index: `seed-repo.json`

```json
{
  "schemaVersion": 1,
  "kind": "seed-repo",
  "publisher": {
    "id": "neuronection",
    "name": "Neuronection",
    "homepage": "https://neuronection.com",
    "contact": "seeds@neuronection.com"
  },
  "packs": [
    {
      "id": "health-core-catalog",
      "path": "packs/neuronection/health-core-catalog",
      "manifest": "packs/neuronection/health-core-catalog/manifest.json",
      "itemTypes": [
        "concepts",
        "diseases",
        "medications",
        "vaccines",
        "clinical_event_types",
        "allergies",
        "anatomy_structures",
        "biomarker_states",
        "default_catalog",
        "concept_edges",
        "biomarker_panels",
        "omb_race_ethnicity"
      ],
      "license": "CC-BY-4.0",
      "role": "catalog",
      "version": "1.0.0",
      "digest": "sha256:…",
      "signature": null
    }
  ]
}
```

- `publisher.id` is stable and MUST match the directory under `packs/`.
- `packs[].id` MUST match the pack's `manifest.json` `id`.
- `packs[].path` MUST be `packs/<publisher>/<pack>`; `manifest` MUST be
  `<path>/manifest.json`.
- `packs[].itemTypes` MUST match the formats actually present in the pack.
- `packs[].digest` is the pack digest over the canonical full manifest + item
  files (see §5), in wire form `sha256:<64 hex>`.
- `packs[].role` (`catalog`/`supplement`/`overlay`) is optional; when present it
  MUST match the manifest role (`catalog` is the default). `catalog` is system,
  priority 0; `supplement` is system, 100–199; `overlay` is tenant, 200+.
- `packs[].signature` is `null` in v1; a detached signature is reserved for a
  later contract.
- No timestamps in the index or manifests. The git tag/commit is the time
  anchor; `version` and `digest` identify content.

The same index is valid when served over HTTPS (`GET /seed-repo.json`).

---

## 3. Pack manifest

The pack manifest is the family seed-pack manifest (ADR-0056):

```json
{
  "id": "health-core-catalog",
  "schema_version": "1.0",
  "version": "1.0.0",
  "role": "catalog",
  "license": "CC-BY-4.0",
  "scope": "system",
  "priority": 0,
  "min_app_version": "0.12.2",
  "description": "Curated Health Assistant catalog: 12 formats, attributed third-party mappings, no ATC/UMLS/WHO ICD-10.",
  "item_files": [
    { "path": "items/concepts/concepts.json", "sha256": "…" }
  ],
  "notices": [
    { "path": "NOTICE", "sha256": "…" },
    { "path": "THIRD-PARTY-NOTICES", "sha256": "…" }
  ],
  "third_party": [
    { "system": "snomed", "license": "CC-BY-4.0", "notice": "THIRD-PARTY-NOTICES" },
    { "system": "hl7", "license": "CC0-1.0", "notice": "THIRD-PARTY-NOTICES" }
  ]
}
```

- `schema_version` is the **pack format**, not the repository layout.
- `license` MUST be in the family allowlist (`Apache-2.0`, `CC-BY-4.0`,
  `CC-BY-SA-4.0`, `CC0-1.0`, `MIT`) and covers our content only.
- `scope` is `system` for public packs; `tenant` packs are refused in a public
  repository.
- `priority` is the precedence band: catalog 0; supplements 100–199; tenant
  overlay 200–999.
- `role` is optional (`catalog`/`supplement`/`overlay`); when absent it means
  `catalog` and is never written into the canonical bytes (digest-safe).
- `replaces` retires/renames `seed_key` bodies; never a silent delete.
- `item_files[]` pins each item file (`path` + raw `sha256`).
- `notices[]` pins each `NOTICE`/`THIRD-PARTY-NOTICES`/`notices/**` file. A
  `NOTICE*` file in the pack root MUST be pinned. A pack with a licensed mapping
  and no pinned notice is refused.
- `third_party[]` declares **every** third-party coding system the pack's items
  use (`system`, `license`, `notice`). `license` is that system's real upstream
  licence text (the manifest validator accepts 1–120 printable characters; the
  pack's own `license` stays on the allowlist). `notice` must name a file
  pinned in `notices[]`. The repo-owned gate
  `scripts/checks/pack-content.mjs` refuses an item whose coding system has no
  entry (`THIRD_PARTY_MISSING`) or an entry whose notice is not pinned
  (`THIRD_PARTY_NOTICE_UNPINNED`).
- `min_app_version` is advisory; the app refuses a pack whose `schema_version`/
  `format_version` it cannot parse, regardless.

---

## 4. Item envelope

Every `items/**/<name>.json` file is an envelope:

```json
{
  "metadata": {
    "item_type": "concepts",
    "format": "concepts",
    "format_version": 1,
    "dataset_vintage": "2026-12-03",
    "license": "CC-BY-4.0",
    "source": { "url": "https://neuronection.com", "retrieved_at": "2026-12-03" },
    "attribution": "Neuronection"
  },
  "items": []
}
```

- `format` + `format_version` select the rule table and the app adapter.
- `item_type` (when declared) MUST equal `format`.
- `dataset_vintage` is the as-of date of the facts (not the publish date).
- `license` MUST equal the manifest licence.
- `metadata` MAY carry forward-compatible keys; an item file is one envelope.
- The `items[]` shape is format-specific and declared by `rules/health.json`
  (prefix, required keys, typed properties, `required_if`, `object_arrays`,
  `derived_key`, refs, caps, `unknown_keys`, `licensed_terms`). The repo-owned
  `pack-content.rules.json` additionally declares `derived_views`: it projects a
  canonical collection (for `default_catalog`, `items[]` filtered by `kind`)
  into the app-compatible arrays (`units[]`/`biomarkers[]`), and
  `scripts/checks/pack-content.mjs` refuses any divergence
  (`DERIVED_VIEW_MISMATCH`). Health tolerates unknown item keys; a new format is
  additive.
- A public pack MUST NOT carry `metadata.source_scope: tenant-template` or any
  personal-data/secret-shaped content.

---

## 5. Versioning, digests and tags

**Three axes, never conflated:**

1. **Repository layout** — `seed-repo.json` `schemaVersion` (`1`).
2. **Pack format** — `manifest.json` `schema_version` (`"1.0"`).
3. **Item format** — item `format` + `format_version` (from `rules/health.json`).

**Content identity:**

- Each item file has `manifest.item_files[].sha256` (raw bytes).
- The **pack digest** is `sha256` over:
  - the manifest bytes after canonical JSON serialization (sorted keys, compact
    separators, no timestamps, UTF-8), then
  - each item file in `item_files` order: `\0` + `path` + `\0` + raw bytes.
- Bare 64-hex is the storage form; `sha256:` is the wire form (index, lock,
  snapshot, API).
- `derive_manifest()` changes exactly two fields — `scope: "system"`,
  `priority: 0` — and nothing else.
- The root index carries the wire digest. The app recomputes it and refuses
  `DIGEST_DRIFT`.
- A release tag is immutable. Use `v<YYYY.MM.DD>` or `v<YYYY.MM.DD>.<n>`; never
  move a tag. A new release gets a new tag.
- Removing an item is a **retire** (`replaces`), not a silent delete.
- A repository may keep old versions in git history; the index lists the current
  version only. The app can pin an older tag explicitly.

---

## 6. Licensing and notices

- Repository docs/tooling: Apache-2.0. Pack data: CC-BY-4.0 by default; each
  pack's `manifest.json` `license` is authoritative for our content.
- Third-party terminology keeps its own terms; the pack licence never relicenses
  it. See [`licensing.md`](licensing.md) and the pack `THIRD-PARTY-NOTICES`.
- Allowed for publication: `Apache-2.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`,
  `CC0-1.0`, `MIT`.
- **Not allowed for publication:** "personal use only", "no redistribution",
  "all rights reserved", unknown/`NOASSERTION`, or any licence that forbids
  derivative/redistributed data. Those sources may appear only as a reference
  (link/attribution, no content) or a private, local-only import.
- **Terminology is a lane, not a pack role**: the unmodified IPS release lives
  under `terminology/snomed-ips/<release>/`; a pack never carries an extract.
- The notice must travel with the content: the manifest pins `notices[]`; the
  archive allowlist admits `NOTICE*`/`LICENSE*`/`notices/**`.

---

## 7. Security and review

- **Data only.** No code, scripts, macros, shell, HTML or executable content.
- **No secrets.** No tokens, cookies, private URLs or credentials.
- **No binaries/images.** JSON only; no symlinks, archive bombs or traversal.
- **No personal data.** The validator scans item/manifest text and refuses
  personal-data- and secret-shaped values and the tenant-template marker.
- **Caps.** Manifest ≤ 256 KB; item file ≤ 5 MB; pack ≤ 64 MB; ≤ 200 item
  files; ≤ 512 entries; format caps in `rules/health.json`.
- **CI.** Every PR runs the validator and the checksum tripwire; gitleaks scans
  history. Actions are pinned to SHAs and `permissions:` is read-only.
- **Review.** Protected default branch, 2FA, maintainer allowlist, signed
  release tags, no force-push. A compromised maintainer is still bounded by the
  app's exact-digest approval.
- **App-side gate.** Even a valid pack is `pending` until an admin approves its
  exact digest. No auto-apply of remote content. Boot never fetches.

---

## 8. Discovery and transports

| Transport | How the app reads it |
|---|---|
| `git` (public, canonical) | Clone at a pinned tag/commit, read `seed-repo.json` / pack manifest, verify digests, discard checkout |
| `registry` (HTTPS) | `GET <base>/seed-repo.json` (or a pack manifest URL), guarded fetch, verify digests |
| `file` (local) | Admin uploads a repository/pack archive; same validation; no network |

A non-git provider serves the same `seed-repo.json` + pack bytes. The layout is
transport-neutral.

---

## 9. Creating a repository

1. Use the family template (`dev/templates/seed-repo/`) or copy this tree.
2. Set `publisher.id`/`name` in `seed-repo.json`; keep
   `packs/<publisher>/<pack>/`.
3. Run the family sync for the product so `schema/`, `scripts/lib/`,
   `scripts/validate.mjs`, `rules/<product>.json` and the checksum are current.
4. Add a pack (`manifest.json` + `items/<format>/…` + notices) and index it.
5. Run `node scripts/validate.mjs --repo . --product health`.
6. Commit; CI validates; tag a release; push. The app adds the repo by URL and
   pins the tag.

---

## 10. Compatibility promise

These additions do **not** require a breaking change:

- new item formats → new `format`/`format_version` and a new `items/<format>/`
  directory (plus a rule-table update and a format doc);
- new transports → same root index; transport is app-side;
- new optional metadata → forward-compatible keys;
- new pack versions → new tag + version + digest; old tags remain immutable;
- signatures → `signature` object replaces `null` without moving the layout.

A breaking change is only justified if the root index or pack envelope itself
changes shape; then `schemaVersion` / `schema_version` bumps and older apps
refuse the repository with a clear message.

---

## Checklist for a pack PR

- [ ] `manifest.json` `id`/`version`/`license`/`role`/`scope`/`priority` correct.
- [ ] Every item file pinned in `item_files` with its raw sha256.
- [ ] `NOTICE` and `THIRD-PARTY-NOTICES` pinned in `notices` when present.
- [ ] `third_party[]` declares every coding system the items use, with its real
      licence and a pinned notice; per-system attribution on licensed terms.
- [ ] Index entry updated with `itemTypes`, `role`, `version`, wire digest.
- [ ] `node scripts/validate.mjs --repo . --product health` green.
- [ ] `node scripts/validate.mjs --check-checksum --repo .` green.
- [ ] `git diff` contains only the intended data, notices and docs.
