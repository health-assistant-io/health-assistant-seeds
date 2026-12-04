# Licensing

Two licences are in play and must not be conflated:

1. **Neuronection's curation** — names, descriptions, seed keys and
   relationships we authored — is **CC-BY-4.0** (`LICENSE-DATA`). The pack
   `manifest.json` `license` is authoritative and covers our content **only**.
2. **Third-party terminology** keeps its own licence and attribution. A code is
   an attributed mapping on our item; the pack never reproduces a third-party
   record, hierarchy or extract. The pack licence is not a relicense.

The repository's docs and tooling are Apache-2.0 (`LICENSE-CODE`; full text in
`LICENSES/Apache-2.0.txt`). Pack data is CC-BY-4.0 (`LICENSE-DATA`; full text in
`LICENSES/CC-BY-4.0.txt`).

## Allowed pack-manifest licences

The family allowlist, enforced by the validator and the app:

- `Apache-2.0`
- `CC-BY-4.0`
- `CC-BY-SA-4.0`
- `CC0-1.0`
- `MIT`

The allowlist applies to the **pack's own** `manifest.license` and
`metadata.license`; it does not relicense third-party terminology. A manifest
`third_party[].license` carries that system's real upstream licence text
(`LOINC License`, `CMS/NCHS public domain (CDC conditions)`, `CC-BY-4.0`,
`CC0-1.0`, …) and points at the pinned notice file. The validator accepts any
trimmed 1–120-character printable string there, while the pack's own licence
stays on the allowlist. Every coding system an item uses must have a
`third_party[]` entry; the repo-owned gate `scripts/checks/pack-content.mjs`
refuses a pack that omits one (`THIRD_PARTY_MISSING`) or whose notice is not
pinned in `notices[]` (`THIRD_PARTY_NOTICE_UNPINNED`).

Not allowed for a public pack: "personal use only", "no redistribution", "all
rights reserved", unknown/`NOASSERTION`, or any licence that forbids derivative
or redistributed data. Content under such terms may appear only as a reference
(link/attribution, no content) or a private, local-only import that is never
published.

## Terminology inventory (IPS-first)

| System | Licence | Attribution | How it appears |
|---|---|---|---|
| SNOMED IPS Terminology 2024-12 | CC BY 4.0 | SNOMED International | Codes + terms as attributed mappings; the unmodified release is the repo lane asset `terminology/snomed-ips/2024-12/` |
| LOINC | LOINC License (Regenstrief) | Regenstrief Institute | Codes; per-item attribution where the item schema allows it, pack-level `THIRD-PARTY-NOTICES` for `default_catalog` biomarkers (the app's `BiomarkerCreate` forbids the extra field); no field/name changes; LP codes only inside their LOINC terms; display name with any extracted code |
| ICD-10-CM | CMS/NCHS public domain + CDC conditions | CDC/NCHS | Codes as attributed mappings; FHIR system `http://hl7.org/fhir/sid/icd-10-cm`; labelled per item |
| CVX | CDC public domain + CDC conditions | CDC | Codes as attributed mappings on vaccine items |
| HL7 v3 | CC0 1.0 | HL7 (courtesy) | Interpretation and data-absent-reason displays |
| CDC race/ethnicity/language | CDC public domain + CDC conditions | CDC | OMB labels/code set as attributed mappings; coding system id `cdc-race-ethnicity` |

### SNOMED: IPS, not the International Edition or the GPS

The pinned source is the **SNOMED IPS Terminology, release 2024-12**
(`SnomedCT_IPSTerminologyRelease_PRODUCTION_20241216T120000Z`, content effective
2024-07-01), under **CC BY 4.0** (19,697 concepts, hierarchy, adaptation
permitted with attribution). Terms may be used **with attribution**; the
attribution value is `SNOMED International`.

- The **SNOMED CT International Edition** and its derivatives are not
  redistributable outside the Affiliate/sub-licence chain; they never enter a
  public pack.
- The **SNOMED Global Patient Set (GPS)** is a **CC BY-ND 4.0** fallback only.
  It permits redistribution of the unmodified extract, but not adaptation; if
  the fallback is ever used, terms must be replaced and only the unmodified
  extract may ship in the lane (`terminology/snomed-gps/<release>/`). Do not
  cite the older "derivatives allowed" wording; it does not govern the 2026
  release.
- No SNOMED/GPS/IPS marks or logos and no implied endorsement.

### Collection, not adaptation

The IPS extract stays **unmodified** in its lane. Our items are our own records
that may reference an IPS code as an attributed mapping; we do not merge our
fields into IPS records, rename or extend them, mint concepts in the SNOMED
namespace, or publish SNOMED relationships between concepts. That keeps the pack
a collection of our content plus attributed mappings, not an adaptation of the
terminology.

Under the GPS fallback the same rule is stricter: an item's `name`,
`description` or `display` must not reproduce a GPS FSN/PT. Under the IPS lane
terms may be used with attribution.

### Registration and confirmation

"Register your use" is a request, not a CC condition. The owner keeps a
**redacted** confirmation (date, release) in the private ops record; the form
asks for name/email/organisation, which must not be published. The licence page
is archived by URL + date + sha. The IPS release package is committed
unmodified in its lane and its package files are pinned by
`terminology/snomed-ips/2024-12/SHA256SUMS`.

### LOINC

Free with conditions. Do not change field names or contents; LOINC part (LP)
codes are used only inside their LOINC terms; a LOINC display name is carried
with any extracted code. Our own concept names are ours; a LOINC code is an
attribute. The `default_catalog` biomarkers carry `coding_system`/`code`
without a per-item `attribution` field because the app's `BiomarkerCreate`
schema forbids extras; the pack-level `THIRD-PARTY-NOTICES` carries the
Regenstrief Institute attribution.

### ICD-10-CM

CMS/NCHS public domain with four CDC conditions (attribution, no-endorsement
disclaimer, no substantive change, "available free"). The FHIR URI is
`http://hl7.org/fhir/sid/icd-10-cm`. The catalog's 57 diagnosis entries are
labelled `icd10cm` with the CM URI; U07.1 (COVID-19) is present in the CM
edition. WHO ICD-10 is an operator supplement and is not distributed here.

### CVX, HL7 v3, CDC lists

CVX (CDC public domain + the CDC conditions), the CDC race/ethnicity/language
lists (same) and HL7 v3 (**CC0**, courtesy attribution) are separate
inventories. Each carries its notice in `THIRD-PARTY-NOTICES`.

## Not in the public catalog

- **ATC** (WHOCC): copying, distribution and changing the material are
  prohibited. ATC is an operator-supplied supplement, never public catalog
  content — no group titles, hierarchy or drug-level codes.
- **UMLS**: never used or redistributed.
- **WHO ICD-10**: an operator supplement; the public catalog uses ICD-10-CM.
- **HPO**: on hold.
- **Anatomy figures**: the CC BY-SA 3.0 third-party set stays an app asset, not
  pack data; keep its notice with the files.

## Notices travel with the content

An operator receives the release zip or the image, not this repository. Every
pack therefore pins `notices[]` (`{path, sha256}`) for its `NOTICE` and
`THIRD-PARTY-NOTICES`, and the archive allowlist admits `NOTICE*`/`LICENSE*`/
`notices/**`. A pack with a licensed mapping and no pinned notice is refused.
The app repo's `NOTICE` covers the app, not the seeds.

## Operator-licensed imports

The public repository gate enforces the licence allowlist. The app import also
accepts an operator pack that declares a licence outside it (for example their
own affiliate edition or proprietary catalog) with mandatory
`notices[]`/`third_party[]`. The app is the transport, not the distributor; the
operator's approval is the licence gate. The declared licence is recorded in the
version manifest and the approval audit event.

## Changing a licence

A licence change is a new pack version and a new release tag. The old tag stays
immutable. A source that loses redistribution rights is retired, not silently
rewritten.
