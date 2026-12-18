<!-- NEURONECTION:HEADER:START -->
<div align="center">

# Health Assistant Seeds

Versioned health catalogs and terminology for Health Assistant.

[Code and data licenses](#license)

**[Add packs](#add-this-repository) · [Packs](#packs) · [Documentation](#documentation)**

Part of the <a href="https://neuronection.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://neuronection.com/logos/neuronection-dark.png?v=4"><img src="https://neuronection.com/logos/neuronection.png?v=4" height="22" align="middle" alt=""></picture>&nbsp;<picture><source media="(prefers-color-scheme: dark)" srcset="https://neuronection.com/logos/neuronection-wordmark-dark.png?v=4"><img src="https://neuronection.com/logos/neuronection-wordmark.png?v=4" height="14" align="middle" alt="Neuronection"></picture></a> family

</div>
<!-- NEURONECTION:HEADER:END -->

## What is Health Assistant Seeds?

This is the official data repository for [Health Assistant](https://github.com/health-assistant-io/health-assistant). Administrators can review and apply catalog updates separately from server upgrades. Each release identifies the exact data by its digest.

## Add this repository

1. As an administrator, open **Settings → Tools → Sources → Add provider → Git repository**.
2. Enter `https://github.com/health-assistant-io/health-assistant-seeds` and select a [release tag](https://github.com/health-assistant-io/health-assistant-seeds/releases).
3. Choose `packs/neuronection/health-core-catalog` from the pack index.
4. Review the pending changes and approve the exact digest before applying the pack.

## Packs

<!-- NEURONECTION:PACKS:START -->
| Pack | Version | Items | Coverage | Minimum app |
| --- | --- | --- | --- | --- |
| [`packs/neuronection/health-core-catalog`](packs/neuronection/health-core-catalog/manifest.json) | 1.1.0 | 451 | Health terminology, diseases, medications and vaccines | 0.12.2 |
<!-- NEURONECTION:PACKS:END -->

Browse the [format index](docs/formats/index.md). The server does not fetch packs at startup. An administrator reviews each new digest before applying it.

### Terminology lane

`terminology/snomed-ips/2024-12/` pins the SNOMED International Patient Summary
(IPS) Terminology release used at publish time to build and verify attributed
SNOMED codes and terms. It is a **repository lane asset**, never a pack role and
never an `items/` entry, and it never creates rows in Health Assistant. The
generated code coverage report is
[`COVERAGE.md`](terminology/snomed-ips/2024-12/COVERAGE.md). See
[`terminology/snomed-ips/2024-12/README.md`](terminology/snomed-ips/2024-12/README.md).

## Validate

```bash
node scripts/validate.mjs --repo . --product health
node scripts/validate.mjs --check-checksum --repo .
```

Submit corrections through a [pull request](CONTRIBUTING.md). Published release tags are immutable.

<!-- NEURONECTION:DOCUMENTATION:START -->
## Documentation

| Task | Guides |
| --- | --- |
| Choose a pack | [Pack index](seed-repo.json) · [Versioning](docs/versioning.md) |
| Review content | [Formats](docs/formats/) · [Terminology](terminology/snomed-ips/2024-12/COVERAGE.md) · [Licensing](docs/licensing.md) |
| Contribute | [Repository contract](docs/repo-contract.md) · [Contributing](CONTRIBUTING.md) · [Security](docs/security.md) |
<!-- NEURONECTION:DOCUMENTATION:END -->

<!-- NEURONECTION:SECURITY:START -->
## Security

Report vulnerabilities privately using the [security policy](SECURITY.md).
<!-- NEURONECTION:SECURITY:END -->

Packs contain data only. The server verifies each digest and never executes repository code. Syncing alone does not apply changes.

<!-- NEURONECTION:LICENSE:START -->
## License

[Apache 2.0 for code and documentation](LICENSE-CODE) · [CC BY 4.0 for data](LICENSE-DATA). Check each pack manifest for its license and third-party attribution.
<!-- NEURONECTION:LICENSE:END -->

The catalog includes attributed SNOMED IPS Terminology (December 2024) and codes from LOINC, ICD-10-CM, CVX, HL7 v3 and CDC lists. Third-party terminology retains its own terms. Keep the [required notices](docs/licensing.md#notices-travel-with-the-content) with redistributed packs. See [excluded terminology](docs/licensing.md#not-in-the-public-catalog) and [operator-licensed imports](docs/licensing.md#operator-licensed-imports).
