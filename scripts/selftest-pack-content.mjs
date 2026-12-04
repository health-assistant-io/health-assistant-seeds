#!/usr/bin/env node
// Negative/positive self-test for the repo-owned pack-content gates:
//   - THIRD_PARTY_MISSING / THIRD_PARTY_NOTICE_UNPINNED
//   - DERIVED_VIEW_MISMATCH
// A green self-test that cannot go red is not evidence, so every gate below is
// exercised on a deliberately tampered pack and the clean pack must have zero
// findings.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalBytes } from "./lib/canonical.mjs";
import { checkRepo } from "./checks/pack-content.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");
const CONFIG = join(REPO, "pack-content.rules.json");

const PACK = "packs/test/pack";
const ITEM_PATH = "items/default_catalog/default_catalog.json";
const NOTICE = "NOTICE";

function baseItemFile() {
  return {
    metadata: {
      item_type: "default_catalog",
      format: "default_catalog",
      format_version: 1,
      license: "CC-BY-4.0",
    },
    items: [
      {
        kind: "unit",
        seed_key: "unit:mg-per-dl",
        symbol: "mg/dL",
        name: "Milligrams per deciliter",
        quantity_type: "MASS_CONCENTRATION",
      },
      {
        kind: "biomarker",
        seed_key: "biomarker:glucose",
        slug: "glucose",
        coding_system: "loinc",
        code: "2345-7",
        name: "Glucose",
      },
    ],
    units: [
      {
        seed_key: "unit:mg-per-dl",
        symbol: "mg/dL",
        name: "Milligrams per deciliter",
        quantity_type: "MASS_CONCENTRATION",
      },
    ],
    biomarkers: [
      {
        seed_key: "biomarker:glucose",
        slug: "glucose",
        coding_system: "loinc",
        code: "2345-7",
        name: "Glucose",
      },
    ],
  };
}

function buildRepo(root, { itemFile, thirdParty } = {}) {
  const packDir = join(root, PACK);
  mkdirSync(join(packDir, "items", "default_catalog"), { recursive: true });
  writeFileSync(join(packDir, NOTICE), "self-test notice\n");
  writeFileSync(join(packDir, ITEM_PATH), JSON.stringify(itemFile, null, 2) + "\n");

  const manifest = {
    id: "pack",
    schema_version: "1.0",
    version: "1.0.0",
    role: "catalog",
    license: "CC-BY-4.0",
    scope: "system",
    priority: 0,
    item_files: [{ path: ITEM_PATH, sha256: "0".repeat(64) }],
    notices: [{ path: NOTICE, sha256: "0".repeat(64) }],
  };
  if (thirdParty !== undefined) manifest.third_party = thirdParty;
  writeFileSync(join(packDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  const index = {
    schemaVersion: 1,
    kind: "seed-repo",
    publisher: { id: "test", name: "Test" },
    packs: [
      {
        id: "pack",
        path: PACK,
        manifest: `${PACK}/manifest.json`,
        itemTypes: ["default_catalog"],
        license: "CC-BY-4.0",
        role: "catalog",
        version: "1.0.0",
        digest: `sha256:${"0".repeat(64)}`,
        signature: null,
      },
    ],
  };
  writeFileSync(join(root, "seed-repo.json"), JSON.stringify(index, null, 2) + "\n");
}

function runCase(id, build, expectedCode) {
  const root = mkdtempSync(join(tmpdir(), `seed-content-${id}-`));
  try {
    build(root);
    const findings = checkRepo(root, { configPath: CONFIG });
    if (expectedCode) {
      const hits = findings.filter((finding) => finding.code === expectedCode);
      if (hits.length === 0) {
        console.error(`FAIL ${id}: expected ${expectedCode}, got ${findings.map((f) => f.code).join(", ") || "none"}`);
        return false;
      }
      console.log(`OK   ${id}: ${expectedCode} (${hits.length} finding(s))`);
      return true;
    }
    if (findings.length > 0) {
      console.error(`FAIL ${id}: expected clean, got ${findings.map((f) => f.code).join(", ")}`);
      return false;
    }
    console.log(`OK   ${id}: clean`);
    return true;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const validThirdParty = [
  { system: "loinc", license: "LOINC License (Regenstrief Institute)", notice: NOTICE },
];

const ok = [
  runCase("clean-pack", (root) => buildRepo(root, { itemFile: baseItemFile(), thirdParty: validThirdParty }), null),
  runCase(
    "missing-third-party-entry",
    (root) =>
      buildRepo(root, {
        itemFile: baseItemFile(),
        thirdParty: [{ system: "snomed", license: "CC-BY-4.0", notice: NOTICE }],
      }),
    "THIRD_PARTY_MISSING"
  ),
  runCase(
    "unpinned-third-party-notice",
    (root) =>
      buildRepo(root, {
        itemFile: baseItemFile(),
        thirdParty: [{ system: "loinc", license: "CC-BY-4.0", notice: "THIRD-PARTY-NOTICES" }],
      }),
    "THIRD_PARTY_NOTICE_UNPINNED"
  ),
  runCase(
    "default-catalog-divergence",
    (root) => {
      const file = baseItemFile();
      file.units[0].symbol = "mg/dl-changed";
      buildRepo(root, { itemFile: file, thirdParty: validThirdParty });
    },
    "DERIVED_VIEW_MISMATCH"
  ),
].every(Boolean);

const realFindings = checkRepo(REPO, { configPath: CONFIG });
if (realFindings.length > 0) {
  console.error(`FAIL real-repo: ${realFindings.map((f) => `${f.code} ${f.path}`).join(", ")}`);
} else {
  console.log("OK   real-repo: clean");
}

// The canonical JSON helper must be deterministic; a sanity assertion keeps the
// self-test honest if the projection comparison is ever rewritten.
if (canonicalBytes({ b: 1, a: 2 }).toString("utf8") !== '{"a":2,"b":1}') {
  console.error("FAIL canonical-json determinism");
  process.exit(1);
}

if (!ok || realFindings.length > 0) process.exit(1);
console.log("pack-content self-test: OK (4 synthetic cases + real repo, 2 red gates proven)");
