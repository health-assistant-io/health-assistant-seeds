# Creating a seed repository

This guide gets a publisher from zero to a pack a Health Assistant instance can
add. The normative contract is [`repo-contract.md`](repo-contract.md).

## 0. Decide what you are publishing

| If you have… | Use |
|---|---|
| clinical concepts, specialties, body systems | `concepts` |
| diagnoses | `diseases` |
| drugs/classes | `medications` |
| vaccine products | `vaccines` |
| allergies | `allergies` |
| clinical event types | `clinical_event_types` |
| anatomy structures | `anatomy_structures` |
| concept relationships | `concept_edges` |
| biomarker states | `biomarker_states` |
| biomarker panels | `biomarker_panels` |
| default units/biomarkers | `default_catalog` |
| OMB race/ethnicity/language labels | `omb_race_ethnicity` |

If the source is "personal use only", "no redistribution", `NOASSERTION` or a
proprietary terminology (ATC, UMLS, WHO ICD-10), stop: do not put its content in
a public pack. Use a reference-only item or keep it private. Third-party terms
that may be redistributed (IPS, LOINC, ICD-10-CM, CVX, HL7 v3, CDC lists) are
attributed mappings, not copied records; see
[`licensing.md`](licensing.md).

## 1. Copy the template

Use the family template (`dev/templates/seed-repo/`) or this repository as a
template. Set the publisher in `seed-repo.json`:

```json
{
  "schemaVersion": 1,
  "kind": "seed-repo",
  "publisher": { "id": "your-org", "name": "Your Org", "homepage": "https://example.org" },
  "packs": []
}
```

`publisher.id` is kebab-case and becomes the directory name
`packs/<publisher>/`.

## 2. Sync the family core

The validator and rules are not yours to edit:

```bash
dev/scripts/sync-seed-pack-contract.sh --repo /path/to/your-seeds --product health
```

This copies `schema/`, `scripts/lib/`, `scripts/validate.mjs`,
`rules/health.json` and regenerates `scripts/validator.checksum.json`. A local
edit is refused; change the canonical in `dev/contracts/seed-repo/` instead.

## 3. Create the pack directory

```text
packs/your-org/your-pack/
  manifest.json
  README.md
  NOTICE
  THIRD-PARTY-NOTICES
  items/<format>/your-source.json
```

Pack id: `<publisher>-<pack>` (e.g. `your-org-your-pack`). The manifest `id` must
match.

## 4. Write the manifest

```json
{
  "id": "your-org-your-pack",
  "schema_version": "1.0",
  "version": "1.0.0",
  "role": "catalog",
  "license": "CC-BY-4.0",
  "scope": "system",
  "priority": 0,
  "min_app_version": "0.12.2",
  "description": "One sentence about the pack.",
  "item_files": [
    { "path": "items/concepts/your-source.json", "sha256": "…" }
  ],
  "notices": [
    { "path": "NOTICE", "sha256": "…" },
    { "path": "THIRD-PARTY-NOTICES", "sha256": "…" }
  ],
  "third_party": [
    { "system": "snomed", "license": "CC-BY-4.0", "notice": "THIRD-PARTY-NOTICES" }
  ]
}
```

- `role`: `catalog` (system, priority 0), `supplement` (system, 100–199) or
  `overlay` (tenant, 200+). A public repository carries system packs only.
- `license`: one of the allowlist; it covers our content only.
- `item_files[].sha256`: the raw sha256 of the item file.
- `notices[].sha256`: the raw sha256 of the notice file.
- `third_party[]`: one entry per coding system the items use, with that
  system's real licence text and a pinned notice. The repo-owned gate refuses an
  item whose system has no entry.
- `version`: bump semver on every content/notice change.

## 5. Write the item envelope

```json
{
  "metadata": {
    "item_type": "concepts",
    "format": "concepts",
    "format_version": 1,
    "dataset_vintage": "2026-12-03",
    "license": "CC-BY-4.0",
    "source": { "url": "https://example.org/source", "retrieved_at": "2026-12-03" },
    "attribution": "Your Org"
  },
  "items": [
    {
      "seed_key": "concept:example",
      "name": "Example Concept",
      "color": "#0f766e"
    }
  ]
}
```

`seed_key` is the identity: `<prefix>:<body>` as declared by
`rules/health.json` (for `concepts`, `concept:`). A licensed code is an
attribute (`coding_system`, `code`, `attribution`), never a copied record. Under
the IPS lane, a term may be reproduced with attribution
`SNOMED International`.

## 6. Add it to the root index

```json
{
  "id": "your-org-your-pack",
  "path": "packs/your-org/your-pack",
  "manifest": "packs/your-org/your-pack/manifest.json",
  "itemTypes": ["concepts"],
  "license": "CC-BY-4.0",
  "role": "catalog",
  "version": "1.0.0",
  "digest": "sha256:…",
  "signature": null
}
```

Run the validator; it reports the computed item shas and pack digest when they
are missing or wrong.

## 7. Validate

```bash
node scripts/validate.mjs --repo . --product health
node scripts/validate.mjs --check-checksum --repo .
```

The validator checks the index, manifests, envelopes, item/notice digests, pack
digest, rules, licence, caps and forbidden files. Fix every error before opening
a PR.

## 8. Publish

- Commit, open a PR, get review.
- Merge; tag a release (`v2026.12.03`), sign the tag if you can.
- Push the tag. Do not move it.
- In Health Assistant: **Settings → Tools → Sources → Add provider → Git
  repository**, paste the URL and the tag. The pack appears as a pending
  version; an admin reviews the diff and approves the exact digest.

## 9. Later changes

- New content: new/updated item file, new shas, new manifest `version`, new pack
  digest, new tag.
- Removed/renamed item: `replaces` in the manifest, not a silent delete.
- Changed notice: update `notices[].sha256` and the index digest in the same
  commit.
- New format: new `items/<format>/` directory + rule-table update + format doc +
  new `format_version`; the repo layout does not change.
- Non-git provider: serve the same `seed-repo.json` and pack bytes over HTTPS;
  no layout change.
