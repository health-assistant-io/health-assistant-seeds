#!/usr/bin/env node
// Repo-owned pack-content gates. The family core under scripts/lib/ is
// vendored read-only; this file owns the checks that are specific to the
// health catalog and must not be synced away:
//   1. every coding system an item uses has a third_party[] entry, and every
//      third_party[].notice is pinned in the pack's notices[];
//   2. default_catalog items[] is canonical and units[]/biomarkers[] equal its
//      projection (the projection lives in pack-content.rules.json).
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson } from "../lib/canonical.mjs";
import { isPlainObject, isSafeRelativePath } from "../lib/manifest.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CONFIG = join(HERE, "..", "..", "pack-content.rules.json");

const CODES = Object.freeze({
  THIRD_PARTY_MISSING: "THIRD_PARTY_MISSING",
  THIRD_PARTY_NOTICE_UNPINNED: "THIRD_PARTY_NOTICE_UNPINNED",
  DERIVED_VIEW_MISMATCH: "DERIVED_VIEW_MISMATCH",
  PACK_CONTENT_INVALID: "PACK_CONTENT_INVALID",
});

function finding(code, path, message) {
  return { code, path: path || "", message };
}

function readJson(file, findings, label) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    findings.push(finding(CODES.PACK_CONTENT_INVALID, label, `cannot read JSON: ${error.message}`));
    return null;
  }
}

function loadConfig(file, findings) {
  const config = readJson(file, findings, file);
  if (!config) return null;
  if (!isPlainObject(config) || config.contract !== "pack-content-rules" || config.schema !== 1) {
    findings.push(
      finding(CODES.PACK_CONTENT_INVALID, file, "config must be contract 'pack-content-rules' schema 1")
    );
    return null;
  }
  if (!Array.isArray(config.coding_system_fields) || config.coding_system_fields.length === 0) {
    findings.push(finding(CODES.PACK_CONTENT_INVALID, file, "coding_system_fields must be a non-empty array"));
    return null;
  }
  if (!Array.isArray(config.system_aliases)) {
    findings.push(finding(CODES.PACK_CONTENT_INVALID, file, "system_aliases must be an array"));
    return null;
  }
  if (!isPlainObject(config.derived_views)) {
    findings.push(finding(CODES.PACK_CONTENT_INVALID, file, "derived_views must be an object"));
    return null;
  }
  return config;
}

function canonicalSystem(value, config) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if ((config.ignore_systems || []).includes(lower)) return null;
  if ((config.ignore_system_prefixes || []).some((prefix) => lower.startsWith(prefix))) return null;
  for (const alias of config.system_aliases) {
    if (!isPlainObject(alias) || typeof alias.id !== "string" || !Array.isArray(alias.match)) continue;
    if (alias.match.some((needle) => typeof needle === "string" && (lower === needle || lower.includes(needle)))) {
      return alias.id;
    }
  }
  return lower;
}

function collectSystems(doc, config) {
  const systems = new Set();
  for (const collection of Object.values(doc)) {
    if (!Array.isArray(collection)) continue;
    for (const item of collection) {
      if (!isPlainObject(item)) continue;
      for (const field of config.coding_system_fields) {
        const system = canonicalSystem(item[field], config);
        if (system) systems.add(system);
      }
      for (const mapping of Array.isArray(item.mappings) ? item.mappings : []) {
        if (!isPlainObject(mapping)) continue;
        const system = canonicalSystem(mapping.system, config);
        if (system) systems.add(system);
      }
    }
  }
  return systems;
}

function checkDerivedViews(doc, format, config, path, findings) {
  const views = config.derived_views[format];
  if (!Array.isArray(views)) return;
  for (const view of views) {
    if (!isPlainObject(view) || typeof view.field !== "string") continue;
    const sourceName = typeof view.from === "string" && view.from ? view.from : "items";
    const source = doc[sourceName];
    if (!Array.isArray(source)) {
      findings.push(
        finding(CODES.DERIVED_VIEW_MISMATCH, path, `canonical '${sourceName}' must be an array`)
      );
      continue;
    }
    const filter = isPlainObject(view.filter) ? view.filter : null;
    const selected = source.filter(
      (entry) => isPlainObject(entry) && (!filter || entry[filter.field] === filter.equals)
    );
    const omit = new Set(Array.isArray(view.omit) ? view.omit : []);
    const expected = selected.map((entry) => {
      const projected = {};
      for (const [key, value] of Object.entries(entry)) if (!omit.has(key)) projected[key] = value;
      return projected;
    });
    if (canonicalJson(doc[view.field]) !== canonicalJson(expected)) {
      findings.push(
        finding(
          CODES.DERIVED_VIEW_MISMATCH,
          path,
          `'${view.field}' does not match the canonical '${sourceName}' (${expected.length} expected entries)`
        )
      );
    }
  }
}

export function checkRepo(repoRoot, { configPath = DEFAULT_CONFIG } = {}) {
  const findings = [];
  const config = loadConfig(configPath, findings);
  if (!config) return findings;

  const index = readJson(join(repoRoot, "seed-repo.json"), findings, "seed-repo.json");
  if (!index) return findings;
  if (!Array.isArray(index.packs)) {
    findings.push(finding(CODES.PACK_CONTENT_INVALID, "seed-repo.json", "packs must be an array"));
    return findings;
  }

  for (const pack of index.packs) {
    if (!isPlainObject(pack) || typeof pack.path !== "string" || typeof pack.manifest !== "string") {
      findings.push(finding(CODES.PACK_CONTENT_INVALID, "seed-repo.json", "pack entries need path + manifest"));
      continue;
    }
    const packDir = join(repoRoot, pack.path);
    const manifest = readJson(join(repoRoot, pack.manifest), findings, pack.manifest);
    if (!manifest) continue;

    const notices = new Set(
      (Array.isArray(manifest.notices) ? manifest.notices : [])
        .filter((entry) => isPlainObject(entry) && typeof entry.path === "string")
        .map((entry) => entry.path)
    );
    const thirdParty = Array.isArray(manifest.third_party) ? manifest.third_party : [];
    const declaredSystems = new Set(
      thirdParty.filter((entry) => isPlainObject(entry) && typeof entry.system === "string").map((entry) => entry.system)
    );
    for (const entry of thirdParty) {
      if (!isPlainObject(entry) || typeof entry.notice !== "string") continue;
      if (!notices.has(entry.notice)) {
        findings.push(
          finding(
            CODES.THIRD_PARTY_NOTICE_UNPINNED,
            pack.manifest,
            `third_party '${entry.system}' notice '${entry.notice}' is not pinned in notices[]`
          )
        );
      }
    }

    const itemFiles = Array.isArray(manifest.item_files) ? manifest.item_files : [];
    for (const itemFile of itemFiles) {
      if (!isPlainObject(itemFile) || typeof itemFile.path !== "string" || !isSafeRelativePath(itemFile.path)) {
        continue;
      }
      const label = `${pack.path}/${itemFile.path}`;
      const doc = readJson(join(packDir, itemFile.path), findings, label);
      if (!doc) continue;
      for (const system of collectSystems(doc, config)) {
        if (!declaredSystems.has(system)) {
          findings.push(
            finding(
              CODES.THIRD_PARTY_MISSING,
              label,
              `coding system '${system}' is used by an item but has no third_party[] entry`
            )
          );
        }
      }
      const format = isPlainObject(doc.metadata) ? doc.metadata.format : undefined;
      if (typeof format === "string") checkDerivedViews(doc, format, config, label, findings);
    }
  }
  return findings;
}

function usage() {
  console.error(`usage: pack-content.mjs [--repo <path>] [--config <path>] [--json]`);
}

function parseArgs(argv) {
  const args = { repo: ".", config: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case "--repo":
        args.repo = argv[++i];
        break;
      case "--config":
        args.config = argv[++i];
        break;
      case "--json":
        args.json = true;
        break;
      case "-h":
      case "--help":
        usage();
        process.exit(0);
        break;
      default:
        console.error(`unknown argument: ${arg}`);
        usage();
        process.exit(2);
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const repo = resolve(args.repo);
  const configPath = args.config ? resolve(args.config) : DEFAULT_CONFIG;
  const findings = checkRepo(repo, { configPath });
  if (args.json) {
    console.log(JSON.stringify({ repo, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(`pack-content ${repo}: OK`);
  } else {
    for (const item of findings) console.log(`${item.code} ${item.path}: ${item.message}`);
  }
  process.exit(findings.length === 0 ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
