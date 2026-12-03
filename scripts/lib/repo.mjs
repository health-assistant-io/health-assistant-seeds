import { lstatSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { CODES, finding } from "./errors.mjs";
import { validateIndex } from "./index.mjs";
import { isSafeRelativePath, packDigest, validateManifest, normalizeDigest } from "./manifest.mjs";
import { checkPackItems } from "./rules.mjs";
import { isPlainObject, SEMVER_RE, LICENSE_ALLOWLIST } from "./manifest.mjs";
import { sha256Hex } from "./canonical.mjs";

export const LIMITS = Object.freeze({
  maxEntries: 512,
  maxFileBytes: 5 * 1024 * 1024,
  maxPackBytes: 64 * 1024 * 1024,
  maxDepth: 16,
});

const PACK_ROOT_FILES = new Set(["manifest.json", "README.md", "LICENSE", "LICENSE-DATA", "CHANGELOG.md", "NOTICE", "THIRD-PARTY-NOTICES", "THIRD-PARTY-NOTICES.md"]);

function readJson(file, findings, path) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    findings.push(finding(CODES.REPO_INDEX_INVALID, path, `cannot read JSON: ${error.message}`));
    return null;
  }
}

function listDir(dir, findings, rel, depth = 0) {
  const entries = [];
  if (depth > LIMITS.maxDepth) {
    findings.push(finding(CODES.ENTRY_CAP, rel, `directory depth exceeds ${LIMITS.maxDepth}`));
    return entries;
  }
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name);
    const relPath = rel ? `${rel}/${name}` : name;
    const stat = lstatSync(abs);
    if (stat.isSymbolicLink()) {
      findings.push(finding(CODES.SYMLINK_FORBIDDEN, relPath, "symlinks are forbidden"));
      continue;
    }
    if (stat.isDirectory()) {
      entries.push(...listDir(abs, findings, relPath, depth + 1));
    } else if (stat.isFile()) {
      entries.push({ rel: relPath, abs, size: stat.size });
    }
  }
  return entries;
}

export function validateRepo(root, { ruleset, adapter } = {}) {
  const findings = [];
  const indexFile = join(root, "seed-repo.json");
  if (!existsSync(indexFile)) {
    findings.push(finding(CODES.REPO_INDEX_INVALID, "seed-repo.json", "missing repository index"));
    return findings;
  }
  const index = readJson(indexFile, findings, "seed-repo.json");
  if (!index) return findings;
  const { findings: indexFindings, packs } = validateIndex(index);
  findings.push(...indexFindings);
  if (Array.isArray(index.packs) && index.packs.length > 200) {
    findings.push(finding(CODES.REPO_INDEX_INVALID, "seed-repo.json", `${index.packs.length} packs exceed the cap of 200`));
  }
  if (indexFindings.length > 0) return findings;

  const packsRoot = join(root, "packs");
  if (!existsSync(packsRoot)) {
    findings.push(finding(CODES.INDEX_PACK_MISSING, "packs", "packs/ directory is missing"));
    return findings;
  }

  const onDisk = [];
  for (const publisher of readdirSync(packsRoot).sort()) {
    const publisherDir = join(packsRoot, publisher);
    const publisherStat = lstatSync(publisherDir);
    if (publisherStat.isSymbolicLink()) {
      findings.push(finding(CODES.SYMLINK_FORBIDDEN, `packs/${publisher}`, "symlinked publisher directory"));
      continue;
    }
    if (!publisherStat.isDirectory()) continue;
    for (const packName of readdirSync(publisherDir).sort()) {
      const packDir = join(publisherDir, packName);
      const packStat = lstatSync(packDir);
      if (packStat.isSymbolicLink()) {
        findings.push(finding(CODES.SYMLINK_FORBIDDEN, `packs/${publisher}/${packName}`, "symlinked pack directory"));
        continue;
      }
      if (!packStat.isDirectory()) continue;
      onDisk.push(`packs/${publisher}/${packName}`);
    }
  }
  const indexed = new Set(packs.map((pack) => pack.path));
  for (const dir of onDisk) {
    if (!indexed.has(dir)) findings.push(finding(CODES.PACK_NOT_INDEXED, dir, "pack directory is not in the index"));
  }

  const itemFilesByPack = [];
  for (const pack of packs) {
    const packDir = join(root, pack.path);
    if (!existsSync(packDir)) {
      findings.push(finding(CODES.INDEX_PACK_MISSING, pack.path, "indexed pack directory is missing"));
      continue;
    }

    const entries = listDir(packDir, findings, pack.path);
    if (entries.length > LIMITS.maxEntries) {
      findings.push(finding(CODES.ENTRY_CAP, pack.path, `${entries.length} entries exceed ${LIMITS.maxEntries}`));
    }

    const manifestFile = join(root, pack.manifest);
    if (!existsSync(manifestFile)) {
      findings.push(finding(CODES.MANIFEST_INVALID, pack.manifest, "manifest.json is missing"));
      continue;
    }
    const manifest = readJson(manifestFile, findings, pack.manifest);
    if (!manifest) continue;
    findings.push(...validateManifest(manifest, pack.manifest, { publicRepo: true }));
    const manifestText = JSON.stringify(manifest);
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(manifestText) || /\b(tenant_id|patient_id|national_id|iban)\b/i.test(manifestText)) {
      findings.push(finding(CODES.PERSONAL_DATA_SHAPED, pack.manifest, "personal-data-shaped value in the manifest"));
    }
    if (/(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{20,})/.test(manifestText)) {
      findings.push(finding(CODES.SECRET_SHAPED, pack.manifest, "secret-shaped value in the manifest"));
    }
    if (manifest.id !== pack.id) {
      findings.push(finding(CODES.MANIFEST_ID_MISMATCH, pack.manifest, `manifest id '${manifest.id}' != index id '${pack.id}'`));
    }
    if (manifest.version !== pack.version) {
      findings.push(finding(CODES.MANIFEST_INVALID, pack.manifest, `manifest version '${manifest.version}' != index version '${pack.version}'`));
    }
    if (manifest.license !== pack.license) {
      findings.push(finding(CODES.MANIFEST_INVALID, pack.manifest, `manifest license '${manifest.license}' != index license '${pack.license}'`));
    }
    if (pack.role !== undefined) {
      const manifestRole = manifest.role ?? "catalog";
      if (pack.role !== manifestRole) {
        findings.push(finding(CODES.MANIFEST_ROLE_MISMATCH, pack.manifest, `index role '${pack.role}' != manifest role '${manifestRole}'`));
      }
    }
    if (!LICENSE_ALLOWLIST.includes(manifest.license)) continue;

    const declared = new Map();
    for (const entry of manifest.item_files || []) {
      if (!isPlainObject(entry) || !isSafeRelativePath(entry.path)) continue;
      declared.set(`${pack.path}/${entry.path}`, entry.sha256);
    }
    let packBytes = 0;
    const itemFiles = [];
    for (const entry of entries) {
      packBytes += entry.size;
      if (entry.size > LIMITS.maxFileBytes) {
        findings.push(finding(CODES.FILE_TOO_LARGE, entry.rel, `${entry.size} bytes exceed ${LIMITS.maxFileBytes}`));
      }
      const relativeToPack = entry.rel.slice(pack.path.length + 1);
      const isItem = declared.has(entry.rel);
      if (isItem) {
        const bytes = readFileSync(entry.abs);
        const actual = sha256Hex(bytes);
        if (actual !== declared.get(entry.rel)) {
          findings.push(finding(CODES.ITEM_DIGEST_MISMATCH, entry.rel, `sha256 ${actual} != manifest ${declared.get(entry.rel)}`));
        }
        itemFiles.push({ path: relativeToPack, bytes });
        continue;
      }
      if (entry.rel.startsWith(`${pack.path}/items/`)) {
        findings.push(finding(CODES.ITEM_FILE_UNLISTED, entry.rel, "item file is not pinned by the manifest"));
        continue;
      }
      if (relativeToPack.startsWith("notices/")) {
        continue;
      }
      if (!entry.rel.includes("/") || entry.rel.slice(pack.path.length + 1).includes("/")) {
        findings.push(finding(CODES.FORBIDDEN_FILE, entry.rel, "file is not allowed in a pack"));
        continue;
      }
      if (!PACK_ROOT_FILES.has(relativeToPack)) {
        findings.push(finding(CODES.FORBIDDEN_FILE, entry.rel, "file is not allowed in a pack"));
      }
    }
    if (packBytes > LIMITS.maxPackBytes) {
      findings.push(finding(CODES.PACK_TOO_LARGE, pack.path, `${packBytes} bytes exceed ${LIMITS.maxPackBytes}`));
    }
    for (const path of declared.keys()) {
      if (!entries.some((entry) => entry.rel === path)) {
        findings.push(finding(CODES.ITEM_FILE_MISSING, path, "manifest pins a file that does not exist"));
      }
    }
    const declaredNotices = new Map((manifest.notices || []).map((entry) => [`${pack.path}/${entry.path}`, entry.sha256]));
    for (const [path, expected] of declaredNotices) {
      const entry = entries.find((candidate) => candidate.rel === path);
      if (!entry) {
        findings.push(finding(CODES.ITEM_FILE_MISSING, path, "manifest pins a notice file that does not exist"));
        continue;
      }
      const actual = sha256Hex(readFileSync(entry.abs));
      if (actual !== expected) {
        findings.push(finding(CODES.ITEM_DIGEST_MISMATCH, path, `notice sha256 ${actual} != manifest ${expected}`));
      }
    }
    for (const entry of entries) {
      const rootFile = entry.rel.slice(pack.path.length + 1);
      if (["NOTICE", "THIRD-PARTY-NOTICES", "THIRD-PARTY-NOTICES.md"].includes(rootFile) && !declaredNotices.has(entry.rel)) {
        findings.push(finding(CODES.MANIFEST_INVALID, entry.rel, "notice file must be pinned in manifest.notices"));
      }
      if (rootFile.startsWith("notices/") && !declaredNotices.has(entry.rel)) {
        findings.push(finding(CODES.MANIFEST_INVALID, entry.rel, "notice file must be pinned in manifest.notices"));
      }
    }

    const digestSafe =
      Array.isArray(manifest.item_files) && manifest.item_files.length === itemFiles.length;
    if (digestSafe) {
      const digest = packDigest(manifest, itemFiles);
      if (normalizeDigest(pack.digest) !== digest.hex) {
        findings.push(
          finding(CODES.PACK_DIGEST_MISMATCH, pack.path, `index digest ${normalizeDigest(pack.digest)} != computed ${digest.hex}`)
        );
      }
    }
    if (ruleset) {
      itemFilesByPack.push({ pack, itemFiles, manifest });
    }
  }

  if (ruleset) {
    for (const { pack, itemFiles, manifest } of itemFilesByPack) {
      const result = checkPackItems({
        files: itemFiles.map((file) => ({ path: `${pack.path}/${file.path}`, bytes: file.bytes })),
        ruleset,
        adapter,
        manifest,
        publicPack: true,
      });
      findings.push(...result.findings);
      const declared = new Set(pack.itemTypes || []);
      const seenFormats = new Set(result.formatsSeen || []);
      for (const itemType of declared) {
        if (!seenFormats.has(itemType)) {
          findings.push(finding(CODES.ITEM_TYPE_MISMATCH, pack.path, `index itemType '${itemType}' has no item file`));
        }
      }
      for (const formatName of seenFormats) {
        if (!declared.has(formatName)) {
          findings.push(finding(CODES.ITEM_TYPE_MISMATCH, pack.path, `item format '${formatName}' is not in index itemTypes`));
        }
      }
    }
  }

  if (!SEMVER_RE.test(index.packs?.[0]?.version ?? "")) {
    // index validation already reported; kept for defensive symmetry
  }
  return findings;
}
