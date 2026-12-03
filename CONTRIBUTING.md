# Contributing to the Health Assistant seed repository

## The rule that never bends

**Packs are data.** A contribution may add or change JSON item files, a manifest,
or documentation. It must not add code, scripts, images, binaries, secrets,
symlinks, or anything the app would execute. The app never runs repository
content.

The validator, schema and rule table are **synced** from the family contract
(`dev/contracts/seed-repo/` via `dev/scripts/sync-seed-pack-contract.sh`). Do not
edit them here; a sync re-run overwrites them and the checksum tripwire fails.

## Before you open a PR

1. Read [`docs/repo-contract.md`](docs/repo-contract.md), the format rules in
   `rules/health.json` and the relevant pack `README`/`NOTICE`.
2. Confirm you have the right to redistribute the data and that its licence is
   in the allowlist ([`docs/licensing.md`](docs/licensing.md)). Third-party
   terminology is an attributed mapping on our item, never a copied record.
3. Run the validator:
   ```bash
   node scripts/validate.mjs --repo . --product health
   node scripts/validate.mjs --check-checksum --repo .
   ```
   It checks the root index, pack manifests, envelopes, item digests, pack
   digest, rules, licence, caps and forbidden files.
4. If you add a new pack, add it to `seed-repo.json` and run the validator again.
5. If you change a pack, bump its `version` (semver), update the item file
   digests in `manifest.json` (and any changed notice digest), and update the
   pack digest in `seed-repo.json`.
6. If you change a notice, update its `sha256` in `manifest.notices` too.

## PR expectations

- One pack or one format change per PR where possible.
- A short description of the source, licence, and how the data was obtained.
- No refactors of unrelated packs.
- No moving tags. A released tag is immutable; a correction is a new version and
  a new tag.
- CI must be green; a maintainer reviews the data, licences and notices.

## Removing data

Do not delete a pack item silently. Use the pack's `replaces` list to
retire/rename a `seed_key`; the app retires only when no other active approved
source provides it. A whole pack can be deprecated in the index with a final
version and a `README` note; keep the git history.

## Terminology lane

Do not commit an extract you did not download from SNOMED International, and do
not subset, translate, rename or repackage the IPS release. The owner records the
release package name and sha256 in `terminology/snomed-ips/<release>/`. If the
extract is not present, the catalog may use only our own terms and codes that do
not depend on extract membership.

## Reporting a security issue

Do not open a public issue for a vulnerability. Follow
[`SECURITY.md`](SECURITY.md) and [`GOVERNANCE.md`](GOVERNANCE.md).
