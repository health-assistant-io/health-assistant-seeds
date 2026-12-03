# Security

## Data only

A pack is JSON data. It must not contain code, scripts, macros, shell commands,
HTML, templates, or anything the app would execute. The app never imports or
runs repository content.

## Forbidden files

- symlinks, hardlinks that escape the pack, absolute paths, `..` segments,
  backslashes;
- binaries, images, archives, fonts, databases;
- dotfiles, editor state, `.env`, keys, tokens, cookies;
- external image URLs;
- a terminology extract inside a pack (the extract belongs in `terminology/`).

The repository validator and the app's pack loader both refuse these.

## Secrets

A pack must not carry credentials. A source descriptor's auth is a *type*,
never a value. Git source credentials are a separate app-side secret slot and are
not part of a public pack.

## Personal data

The catalog is public reference data: no patient or user data, no tenant
identifiers, no `source_scope: tenant-template` marker from a tenant export. The
validator scans manifest and item text and refuses personal-data- and
secret-shaped values; generation is pinned to `tenant_id=None`.

## Caps

| Limit | Value |
|---|---|
| Manifest | 256 KB |
| Item file | 5 MB |
| Pack | 64 MB |
| Item files | 200 |
| Pack entries (files + dirs) | 512 |
| JSON depth | 32 |
| JSON nodes | 100,000 |

Format docs and `rules/health.json` add their own item caps. The app enforces the
same or tighter values.

## Terminology lane

`terminology/` is not a pack and is never installed. The IPS release is kept
unmodified with its notice and release record. Do not subset, translate, rename
or repackage it; do not commit an extract you did not register/download from
SNOMED International.

## Review and release

- Protected default branch, 2FA, maintainer allowlist.
- CI runs `node scripts/validate.mjs --repo . --product health` and the
  checksum tripwire on every PR; gitleaks scans history.
- Actions are pinned to SHAs; workflow `permissions:` is read-only; a PR builds
  nothing and publishes nothing.
- Release tags are signed where possible and never moved.
- The app still requires an admin to approve the exact pack digest; a repository
  action can never auto-apply content.

## Revocation

A bad pack is corrected by a new version and tag, plus a note in the pack
`CHANGELOG`. Instances revoke the bad digest and re-apply the previous approved
version. A compromised maintainer is bounded by the app's digest approval, not by
repository trust.
