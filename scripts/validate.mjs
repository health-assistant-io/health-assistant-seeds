#!/usr/bin/env node
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CODES } from "./lib/errors.mjs";
import { validateRepo } from "./lib/repo.mjs";
import { validateRuleset } from "./lib/rules.mjs";
import { bareDigest, canonicalBytes, sha256Hex, wireDigest } from "./lib/canonical.mjs";
import { deriveManifest, packDigest } from "./lib/manifest.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

function firstExisting(candidates) {
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  return candidates[0];
}

const RULES_DIR = firstExisting([join(HERE, "rules"), join(HERE, "..", "rules")]);
const FIXTURES_DIR = firstExisting([join(HERE, "fixtures"), join(HERE, "..", "fixtures")]);

function usage() {
  console.error(`usage: validate.mjs --repo <path> [--product career|health] [--rules <path>] [--json]
       validate.mjs --self-test
       validate.mjs --expect-red <CODE> --repo <fixture-path> [...]
       validate.mjs --check-checksum --repo <path>`);
}

function parseArgs(argv) {
  const args = { repo: null, product: null, rules: null, json: false, selfTest: false, expectRed: null, checkChecksum: false, caseId: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case "--repo":
        args.repo = argv[++i];
        break;
      case "--product":
        args.product = argv[++i];
        break;
      case "--rules":
        args.rules = argv[++i];
        break;
      case "--json":
        args.json = true;
        break;
      case "--self-test":
        args.selfTest = true;
        break;
      case "--expect-red":
        args.expectRed = argv[++i];
        break;
      case "--check-checksum":
        args.checkChecksum = true;
        break;
      case "--case":
        args.caseId = argv[++i];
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

function loadRules(path) {
  const ruleset = JSON.parse(readFileSync(path, "utf8"));
  const findings = validateRuleset(ruleset);
  if (findings.length > 0) {
    console.error(`ruleset ${path} is invalid:`);
    for (const item of findings) console.error(`  - ${item.message}`);
    process.exit(2);
  }
  return ruleset;
}

async function loadAdapter(product) {
  const file = join(RULES_DIR, `${product}.mjs`);
  if (!existsSync(file)) return null;
  const mod = await import(file);
  return typeof mod.checkPack === "function" ? mod.checkPack : null;
}

function checksumFindings(repo) {
  const manifestFile = join(repo, "scripts", "validator.checksum.json");
  if (!existsSync(manifestFile)) {
    return [{ code: CODES.VALIDATOR_CHECKSUM_MISMATCH, path: "scripts/validator.checksum.json", message: "checksum manifest is missing" }];
  }
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const findings = [];
  for (const [rel, expected] of Object.entries(manifest.files || {})) {
    const file = join(repo, rel);
    if (!existsSync(file)) {
      findings.push({ code: CODES.VALIDATOR_CHECKSUM_MISMATCH, path: rel, message: "checksummed file is missing" });
      continue;
    }
    const actual = sha256Hex(readFileSync(file));
    if (actual !== expected) {
      findings.push({ code: CODES.VALIDATOR_CHECKSUM_MISMATCH, path: rel, message: `sha256 ${actual} != ${expected}` });
    }
  }
  return findings;
}

function selfTest() {
  const findings = [];
  const vectorsFile = join(FIXTURES_DIR, "vectors.json");
  if (!existsSync(vectorsFile)) {
    findings.push({ code: "SELFTEST", path: "fixtures/vectors.json", message: "vectors are missing" });
    return findings;
  }
  const vectors = JSON.parse(readFileSync(vectorsFile, "utf8"));
  for (const vector of vectors.digest || []) {
    const files = (vector.files || []).map((file) => ({ path: file.path, bytes: Buffer.from(file.content, "utf8") }));
    const digest = packDigest(vector.manifest, files);
    if (digest.hex !== vector.sha256) {
      findings.push({ code: "SELFTEST", path: vector.name, message: `digest ${digest.hex} != ${vector.sha256}` });
    }
    if (digest.wire !== `sha256:${vector.sha256}`) {
      findings.push({ code: "SELFTEST", path: vector.name, message: "wire form mismatch" });
    }
  }
  for (const vector of vectors.derive || []) {
    const derived = deriveManifest(vector.manifest);
    if (canonicalBytes(derived).toString("utf8") !== canonicalBytes(vector.expected).toString("utf8")) {
      findings.push({ code: "SELFTEST", path: vector.name, message: "derive_manifest output differs" });
    }
  }
  for (const product of ["career", "health"]) {
    const file = join(RULES_DIR, `${product}.json`);
    if (!existsSync(file)) continue;
    findings.push(...validateRuleset(JSON.parse(readFileSync(file, "utf8"))));
  }
  return findings;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.selfTest) {
    const findings = selfTest();
    for (const item of findings) console.error(`  ${item.code} ${item.path}: ${item.message}`);
    if (findings.length > 0) process.exit(1);
    console.log("seed-repo self-test: OK");
    return;
  }

  if (!args.repo) {
    args.repo = ".";
  }
  if (!args.repo) {
    usage();
    process.exit(2);
  }
  const repo = resolve(args.repo);
  if (!statSync(repo).isDirectory()) {
    console.error(`not a directory: ${repo}`);
    process.exit(2);
  }

  if (args.checkChecksum) {
    const findings = checksumFindings(repo);
    if (args.json) console.log(JSON.stringify({ repo, findings }, null, 2));
    else for (const item of findings) console.log(`${item.code} ${item.path}: ${item.message}`);
    process.exit(findings.length === 0 ? 0 : 1);
  }

  if (args.caseId) {
    const casesFile = join(FIXTURES_DIR, "cases.mjs");
    if (!existsSync(casesFile)) {
      console.error("--case: fixtures/cases.mjs is missing");
      process.exit(2);
    }
    const { CASES } = await import(casesFile);
    const item = CASES.find((entry) => entry.id === args.caseId);
    if (!item) {
      console.error(`--case: unknown case '${args.caseId}'`);
      process.exit(2);
    }
    const product = args.product || (item.product === "any" ? "career" : item.product);
    const ruleset = loadRules(args.rules || join(RULES_DIR, `${product}.json`));
    const adapter = await loadAdapter(product);
    const root = mkdtempSync(join(tmpdir(), "seed-case-"));
    let code = 1;
    try {
      item.build(root);
      const findings = validateRepo(root, { ruleset, adapter });
      for (const finding of findings) console.log(`${finding.code} ${finding.path}: ${finding.message}`);
      const expected = args.expectRed || item.expect?.code || null;
      if (expected) {
        const hit = findings.some((finding) => finding.code === expected);
        console.log(hit ? `expected ${expected}: OK (${findings.filter((f) => f.code === expected).length} finding(s))` : `expected ${expected}: MISSING`);
        code = hit ? 0 : 1;
      } else {
        console.log(findings.length === 0 ? `case ${item.id}: OK (clean)` : `case ${item.id}: ${findings.length} finding(s)`);
        code = findings.length === 0 ? 0 : 1;
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    process.exit(code);
  }

  const index = JSON.parse(readFileSync(join(repo, "seed-repo.json"), "utf8"));
  const product = args.product || (index.kind === "career-seed-repo" ? "career" : "health");
  const rulesPath = args.rules || join(RULES_DIR, `${product}.json`);
  const ruleset = loadRules(rulesPath);
  const adapter = await loadAdapter(product);

  const findings = validateRepo(repo, { ruleset, adapter });

  if (args.json) {
    console.log(JSON.stringify({ repo, product, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(`seed-repo ${product}: OK (${repo})`);
  } else {
    for (const item of findings) console.log(`${item.code} ${item.path}: ${item.message}`);
  }

  if (args.expectRed) {
    const hit = findings.filter((item) => item.code === args.expectRed);
    if (hit.length === 0) {
      console.error(`expected ${args.expectRed}, got none`);
      process.exit(1);
    }
    console.log(`expected ${args.expectRed}: OK (${hit.length} finding(s))`);
    process.exit(0);
  }
  process.exit(findings.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error.stack || String(error));
  process.exit(2);
});
