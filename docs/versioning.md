# Versioning

A seed repository has independent version axes. Do not collapse them into one
number.

| Axis | Field | Bumps when | Old readers |
|---|---|---|---|
| Repository layout | `seed-repo.json` `schemaVersion` | the root index or the `packs/` layout changes shape | refuse an unknown major with a clear error |
| Pack format | `manifest.json` `schema_version` | the pack envelope changes shape | refuse an unknown major |
| Item format | item `metadata.format` + `format_version` | the item wire shape or adapter changes | store the version, show "unsupported format", never execute |
| Pack content | `manifest.json` `version` (semver) | item content changes | older versions remain in git; the index lists the current one |
| Data vintage | `metadata.dataset_vintage` | the facts' as-of date changes | display only; never a version substitute |
| Terminology lane | `terminology/snomed-ips/<release>/` | the pinned IPS release changes | the catalog must be re-verified against the new extract |

## Semver rules for pack content

- **patch** — corrected facts, no shape change (a typo, an attribution fix that
  does not change the item set).
- **minor** — additive items or optional fields.
- **major** — removed/renamed items, or a breaking item shape (which normally
  also bumps the item `format_version`).

The real catalog starts its own content history at `1.0.0` (P1.3); the
scaffold `0.1.0` placeholder is not published as a catalog release.

## Digests

- `manifest.item_files[].sha256` is the raw sha256 of each item file.
- `manifest.notices[].sha256` is the raw sha256 of each pinned notice file.
- The **pack digest** is sha256 over the canonical full manifest (sorted keys,
  compact separators, no timestamps) followed by each item file in
  `item_files` order as `path + \0 + bytes`.
- `seed-repo.json` carries the pack digest in wire form (`sha256:<64 hex>`).
  The app recomputes it and refuses `DIGEST_DRIFT`.
- `null` signatures are valid in v1; the app still requires admin approval.
- The pinned `NOTICE`/`THIRD-PARTY-NOTICES` are **inside** the manifest, so a
  notice edit changes the pack digest. Update both the notice sha and the index
  digest in the same commit.

## Tags

- One immutable tag per release: `v2026.12.03` or `v2026.12.03.2`.
- Never move or delete a released tag. A correction is a new version + new tag.
- The app pins a tag/commit; `main` is for review, not for production pinning.
- The first tag waits for the licence/term clearance (P1.1, P1.8). `1.0.0` is
  the first catalog release candidate; the scaffold is not tagged as a catalog
  release.

## Additive evolution

These do not require a breaking change:

- a new `format` under a new `items/<format>/` directory (plus a rule-table and
  format-doc update);
- a new optional metadata key;
- a new transport (HTTPS registry, private/paid) serving the same tree;
- a signature object replacing `null`;
- a new pack under `packs/<publisher>/`;
- a new supplement pack in the system band (priority 100–199).

Only a change to the root index fields or the pack envelope itself justifies a
`schemaVersion` / `schema_version` bump.
