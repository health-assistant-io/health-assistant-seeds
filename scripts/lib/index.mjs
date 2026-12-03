import { WIRE, bareDigest } from "./canonical.mjs";
import { CODES, finding } from "./errors.mjs";
import { ID_RE, PACK_ROLES, SEMVER_RE, isPlainObject, isSafeRelativePath } from "./manifest.mjs";

export const REPO_SCHEMA_VERSION = 1;
export const REPO_KINDS = ["seed-repo", "career-seed-repo"];
const PACK_PATH_RE = /^packs\/([a-z][a-z0-9-]{1,63})\/([a-z][a-z0-9-]{1,63})$/;
const ITEM_TYPE_RE = /^[a-z][a-z0-9_]{1,63}$/;

export function validateIndex(index, path = "seed-repo.json") {
  const findings = [];
  const add = (code, message) => findings.push(finding(code, path, message));

  if (!isPlainObject(index)) {
    add(CODES.REPO_INDEX_INVALID, "index must be a JSON object");
    return { findings, packs: [] };
  }
  if (index.schemaVersion !== REPO_SCHEMA_VERSION) {
    add(CODES.REPO_SCHEMA_UNSUPPORTED, `schemaVersion must be ${REPO_SCHEMA_VERSION}`);
  }
  if (!REPO_KINDS.includes(index.kind)) {
    add(CODES.REPO_KIND_UNKNOWN, `kind must be one of ${REPO_KINDS.join(", ")}`);
  }
  const publisher = index.publisher;
  if (!isPlainObject(publisher) || !ID_RE.test(publisher.id) || typeof publisher.name !== "string" || !publisher.name) {
    add(CODES.REPO_PUBLISHER_INVALID, "publisher requires a kebab-case id and a name");
  }
  if (publisher && publisher.homepage !== undefined && !/^https:\/\//.test(publisher.homepage)) {
    add(CODES.REPO_PUBLISHER_INVALID, "publisher.homepage must be https");
  }
  const packs = Array.isArray(index.packs) ? index.packs : [];
  if (!Array.isArray(index.packs) || packs.length === 0) {
    add(CODES.REPO_INDEX_INVALID, "packs must be a non-empty array");
  }
  const ids = new Set();
  const paths = new Set();
  for (const pack of packs) {
    if (!isPlainObject(pack)) {
      add(CODES.REPO_INDEX_INVALID, "pack entries must be objects");
      continue;
    }
    if (typeof pack.id !== "string" || !ID_RE.test(pack.id)) {
      add(CODES.REPO_INDEX_INVALID, `pack id '${pack.id}' is not kebab-case`);
    }
    if (ids.has(pack.id)) add(CODES.REPO_DUPLICATE_PACK, `duplicate pack id '${pack.id}'`);
    ids.add(pack.id);
    const match = typeof pack.path === "string" ? PACK_PATH_RE.exec(pack.path) : null;
    if (!match) {
      add(CODES.REPO_INDEX_INVALID, `pack path '${pack.path}' must be packs/<publisher>/<pack>`);
    } else if (publisher && match[1] !== publisher.id) {
      add(CODES.REPO_PUBLISHER_INVALID, `pack path publisher '${match[1]}' != publisher.id '${publisher.id}'`);
    }
    if (paths.has(pack.path)) add(CODES.REPO_DUPLICATE_PACK, `duplicate pack path '${pack.path}'`);
    paths.add(pack.path);
    if (pack.manifest !== `${pack.path}/manifest.json`) {
      add(CODES.REPO_INDEX_INVALID, `manifest must be '${pack.path}/manifest.json'`);
    }
    if (!Array.isArray(pack.itemTypes) || pack.itemTypes.length === 0 || !pack.itemTypes.every((t) => ITEM_TYPE_RE.test(t))) {
      add(CODES.REPO_INDEX_INVALID, `pack '${pack.id}' itemTypes must be a non-empty array of format names`);
    }
    if (!SEMVER_RE.test(pack.version)) {
      add(CODES.REPO_INDEX_INVALID, `pack '${pack.id}' version must be semver`);
    }
    if (typeof pack.digest !== "string" || !WIRE.test(pack.digest)) {
      add(CODES.REPO_INDEX_INVALID, `pack '${pack.id}' digest must be sha256:<64 hex>`);
    }
    if (pack.signature !== undefined && pack.signature !== null && typeof pack.signature !== "string") {
      add(CODES.REPO_INDEX_INVALID, `pack '${pack.id}' signature must be a string or null`);
    }
    if (pack.role !== undefined && !PACK_ROLES.includes(pack.role)) {
      add(CODES.REPO_INDEX_INVALID, `pack '${pack.id}' role must be one of ${PACK_ROLES.join(", ")}`);
    }
    for (const key of Object.keys(pack)) {
      if (!["id", "path", "manifest", "itemTypes", "license", "role", "version", "digest", "signature"].includes(key)) {
        add(CODES.REPO_INDEX_INVALID, `unknown pack key '${key}'`);
      }
    }
  }
  return { findings, packs };
}

export function indexPackDigest(pack) {
  return bareDigest(pack.digest);
}

export function packDirFromPath(root, packPath) {
  return `${root}/${packPath}`;
}

export { isSafeRelativePath };
