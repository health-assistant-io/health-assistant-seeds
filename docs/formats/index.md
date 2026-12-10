# Health format rules

The current authority is the synced rule table
[`../../rules/health.json`](../../rules/health.json). This page is an index, not
a replacement for it. The catalog content is populated (P1.3); full per-format
guides are completed in P1.4, so a third-party author should read the rule table
until then.

Every format is one item file `items/<format>/<name>.json` whose envelope
declares `format` + `format_version` (v1). `unknown_keys` is `tolerate` for
health. A licensed code is an attribute on our item (`coding_system` + `code` +
`attribution` or a mapping), never a copied terminology record.

| Format | `seed_key` prefix | What it holds | Licensed terms |
|---|---|---|---|
| `concepts` | `concept:` | clinical concepts, specialties, body systems | SNOMED (IPS), LOINC, ATC, NCIt, MONDO, DOID, MAxO |
| `diseases` | `concept:` | diagnoses | ICD-10-CM, MONDO, DOID, NCIt |
| `medications` | `medication:` | drugs and classes | ATC (operator supplement only; none in the public catalog) |
| `vaccines` | `vaccine:` | vaccine products | CVX, ATC, SNOMED |
| `allergies` | `allergy:` | allergens | — |
| `clinical_event_types` | `clinical-event-type:` | clinical event taxonomy | — |
| `anatomy_structures` | `anatomy:` | anatomy | SNOMED (IPS), Uberon |
| `concept_edges` | `concept-edge:` | relationships between our concepts | — |
| `biomarker_states` | `biomarker-state:` | state vocabulary | SNOMED (IPS), HL7, custom (`urn:uuid:health-assistant:custom-state`) |
| `default_catalog` | `biomarker:`, `unit:` | default biomarkers and units | LOINC, custom (`ha-*`) |
| `biomarker_panels` | `panel-membership:` | panel membership edges | — |
| `omb_race_ethnicity` | `race:`, `ethnicity:`, `language:` | OMB pass-through labels | CDC (race/ethnicity, `cdc-race-ethnicity`) |

### The two non-`items[]` formats

`default_catalog` and `omb_race_ethnicity` keep the app's historical named
collections (`units[]`/`biomarkers[]` and `races[]`/`ethnicities[]`/`languages[]`)
so the current app parser can consume them. Each file also carries a canonical
`items[]` projection of the same entries for the repository rule engine: a unit
or biomarker item is tagged `kind: "unit" | "biomarker"`; an OMB item is the
`race:`/`ethnicity:`/`language:` row. For `default_catalog`, `items[]` is the
single source of truth: the repo-owned `pack-content.rules.json` declares
`derived_views` and `scripts/checks/pack-content.mjs` projects
`units[]`/`biomarkers[]` from `items[]`, refusing any difference
(`DERIVED_VIEW_MISMATCH`). The app shape is unchanged.

Licensed-term attribution is enforced per system by the rule table
(`licensed_terms.attributions`). Under the pinned IPS lane the SNOMED attribution
is `SNOMED International`; a licensed term or mapping without it is
`LICENSED_TERM_UNATTRIBUTED`. The full licence inventory is in
[`../licensing.md`](../licensing.md).

## Envelope

```json
{
  "metadata": {
    "item_type": "concepts",
    "format": "concepts",
    "format_version": 1,
    "dataset_vintage": "2026-12-03",
    "license": "CC-BY-4.0",
    "source": { "url": "https://example.org/source", "retrieved_at": "2026-12-03" },
    "attribution": "Neuronection"
  },
  "items": []
}
```

`metadata.item_type` must equal `format`; `metadata.license` must equal the pack
licence; `dataset_vintage` is `YYYY-MM-DD`. A public pack must not carry
`metadata.source_scope: tenant-template`.

## Adding a format

A new format is additive: add `items/<format>/` with `format_version: 1`, a rule
entry in `rules/health.json` (in the canonical `dev/contracts/seed-repo/`, then
sync), a `derived_views` entry in the repo-owned `pack-content.rules.json` when
the format has a second representation, a format doc here, and the item content.
The repository layout does not change.
