# SNOMED IPS Terminology — pinned lane, release 2026-11

This directory is the repository's **terminology lane**, not a seed pack. It
holds the pinned, unmodified SNOMED International **IPS Terminology** release
used at publish time to build and verify the SNOMED codes and attributed terms
carried by the catalog. Terminology is never installed as a pack and never
creates rows in Health Assistant.

## Pin

| Field | Value |
|---|---|
| Product | SNOMED International Patient Summary (IPS) Terminology |
| Release | **November 2026** (`2026-11`) |
| Licence | **Creative Commons Attribution 4.0 International (CC BY 4.0)** |
| Licence deed | https://creativecommons.org/licenses/by/4.0/ (accessed 2026-12-03) |
| Product/terms page | https://www.snomed.org/international-patient-summary-terminology-ips (accessed 2026-12-03) |
| Release package | `SnomedCT_IPSTerminologyRelease_…Z.zip` (exact filename as published by SNOMED International) |
| Attribution | SNOMED International |
| Owner decision | H80-P1.1, signed 2026-12-03 (option A: IPS lane, attributed terms) |

The release page and the CC BY 4.0 licence page are archived by the owner with
the release record (URL + access date + sha256). The written confirmation of the
licence is kept in the private ops record, not in this public repository.

## The extract is not committed yet

The IPS release is behind SNOMED International's registration form. The **owner
must register/download the release and add the unmodified archive here**; this
scaffold deliberately does not fabricate or embed an extract.

When the owner adds it:

1. Drop the unmodified release archive into this directory.
2. Record the archive sha256 in `EXTRACT.sha256` and add the exact filename to
   the table above.
3. Keep the release's own licence/notice files alongside the archive; do not
   rewrite, subset, translate or repackage them.
4. Re-run the repository validator and commit the archive in the same change as
   the recorded sha256.

Until the extract is added, the catalog's code→PT/FSN coverage report is
**pending** and is not fabricated: the pack carries the existing codes as
attributed mappings and records the pending check in its README. The SNOMED
attribution in `rules/health.json` (`SNOMED International`) is present on every
catalog item that carries a SNOMED code or term. The duplicate `394812008` is
resolved separately: a live SNOMED CT lookup resolves it to “Dental medicine
specialties” (inactive), so the catalog removes it from both specialties instead
of reassigning it.

## Use rules

- Codes may be attributed mappings on our items; the item stays ours and the
  code is an attribute.
- Terms may be reproduced **with attribution** under CC BY 4.0. The attribution
  value is `SNOMED International` and must be present on every catalog item that
  carries an IPS-derived term (`licensed_terms.attributions.snomed` in
  `rules/health.json`).
- The extract stays **unmodified** and separate from the pack. The pack's
  `license` covers our content only; the IPS content is not relicensed.
- No SNOMED or IPS marks or logos, and no implied endorsement.
- A pack never carries a terminology extract (`items/` is for catalog items
  only).

See [`../../../NOTICE`](../../../NOTICE) and
[`../../../docs/licensing.md`](../../../docs/licensing.md) for the full notice
and licence inventory.
