# Minimal pack template

This directory is a checklist, not a second copy of a pack. The canonical
minimal health pack is
[`packs/neuronection/health-core-catalog`](../../packs/neuronection/health-core-catalog) —
it is valid and the repo validator checks it.

To start a pack:

1. Copy an existing pack under `packs/` to `packs/<your-publisher>/<your-pack>/`.
2. Rename the directory, the `manifest.json` `id` (`<your-publisher>-<your-pack>`),
   and the item file.
3. Replace the item `seed_key`/`name`/data with your content. Use only a format
   declared in `rules/health.json`; a licensed code is an attribute with its
   attribution, never a copied term.
4. Set `manifest.version` (start at `1.0.0`), `role`, `license`, `scope`,
   `priority` and the `item_files[].sha256` values.
5. Add `NOTICE` and `THIRD-PARTY-NOTICES` if you carry third-party content, and
   pin them in `manifest.notices`.
6. Add the pack to the root `seed-repo.json` with `path`, `manifest`, `itemTypes`,
   `license`, `role`, `version` and `digest` (leave the digest wrong at first).
7. Run `node scripts/validate.mjs --repo . --product health`. It prints the
   computed item shas and pack digest when they are wrong; copy them in and
   rerun until `OK`.
8. Commit; open a PR; tag a release.

The layout is deliberately fixed: `packs/<publisher>/<pack>/manifest.json` +
`items/<format>/…`. New formats are new `items/<format>/` directories with a
new `format_version` and a rule-table entry; they do not change the directory
structure.
