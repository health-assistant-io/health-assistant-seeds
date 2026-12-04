import { HEX64, WIRE, bareDigest, canonicalBytes, sha256Hex, wireDigest } from "./canonical.mjs";
import { CODES, finding } from "./errors.mjs";

export const PACK_SCHEMA_VERSION = "1.0";
export const LICENSE_ALLOWLIST = ["Apache-2.0", "CC-BY-4.0", "CC-BY-SA-4.0", "CC0-1.0", "MIT"];
export const PACK_ROLES = ["catalog", "supplement", "overlay"];
export const ID_RE = /^[a-z][a-z0-9-]{2,63}$/;
export const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
export const REPLACE_RE = /^[a-z0-9][a-z0-9._/-]{0,119}$/;

const MANIFEST_KEYS = new Set([
  "id",
  "schema_version",
  "version",
  "license",
  "role",
  "scope",
  "priority",
  "min_app_version",
  "description",
  "replaces",
  "item_files",
  "notices",
  "third_party",
]);
const TIMESTAMP_KEY = /^(created_at|updated_at|generated_at|seeded_at|exported_at|built_at|last_updated|last_modified|timestamp)$/i;

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isSafeRelativePath(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return false;
  if (value.includes("\0") || value.includes("\\")) return false;
  if (value.startsWith("/") || /^[A-Za-z]:/.test(value)) return false;
  const parts = value.split("/");
  return parts.every((part) => part !== "" && part !== "." && part !== "..");
}

export function validateManifest(manifest, path = "manifest.json", options = {}) {
  const findings = [];
  const add = (code, message, extra) =>
    findings.push(finding(code, path, message, extra));

  if (!isPlainObject(manifest)) {
    add(CODES.MANIFEST_INVALID, "manifest must be a JSON object");
    return findings;
  }

  for (const key of Object.keys(manifest)) {
    if (TIMESTAMP_KEY.test(key)) {
      add(CODES.MANIFEST_TIMESTAMP_FORBIDDEN, `manifest key '${key}' makes the digest unstable`);
    } else if (!MANIFEST_KEYS.has(key)) {
      add(CODES.MANIFEST_INVALID, `unknown manifest key '${key}'`);
    }
  }

  if (manifest.schema_version !== PACK_SCHEMA_VERSION) {
    add(
      CODES.MANIFEST_SCHEMA_UNSUPPORTED,
      `schema_version must be '${PACK_SCHEMA_VERSION}' (got ${JSON.stringify(manifest.schema_version)})`
    );
  }
  if (typeof manifest.id !== "string" || !ID_RE.test(manifest.id)) {
    add(CODES.MANIFEST_INVALID, "id must be kebab-case, 3–64 chars");
  }
  if (typeof manifest.version !== "string" || !SEMVER_RE.test(manifest.version)) {
    add(CODES.MANIFEST_INVALID, "version must be semver");
  }
  if (!LICENSE_ALLOWLIST.includes(manifest.license)) {
    add(CODES.MANIFEST_LICENSE_NOT_ALLOWED, `license '${manifest.license}' is not allowed`);
  }
  if (manifest.scope !== "system" && manifest.scope !== "tenant") {
    add(CODES.MANIFEST_INVALID, "scope must be 'system' or 'tenant'");
  } else if (options.publicRepo !== false && manifest.scope === "tenant") {
    add(CODES.MANIFEST_SCOPE_NOT_ALLOWED, "a public seed repository carries system packs only");
  }
  const priority = manifest.priority;
  if (!Number.isInteger(priority) || priority < 0 || priority > 999) {
    add(CODES.MANIFEST_INVALID, "priority must be an integer 0–999");
  } else if (manifest.scope === "system" && priority > 199) {
    add(CODES.MANIFEST_PRIORITY_SCOPE_MISMATCH, "system packs use priority 0–199");
  } else if (manifest.scope === "tenant" && priority < 200) {
    add(CODES.MANIFEST_PRIORITY_SCOPE_MISMATCH, "tenant packs use priority 200–999");
  }
  if (manifest.role !== undefined) {
    if (!PACK_ROLES.includes(manifest.role)) {
      add(CODES.MANIFEST_INVALID, `role must be one of ${PACK_ROLES.join(", ")}`);
    } else if (manifest.role === "catalog") {
      if (manifest.scope !== "system") {
        add(CODES.MANIFEST_SCOPE_NOT_ALLOWED, "a catalog pack is system-scope");
      } else if (priority !== 0) {
        add(CODES.MANIFEST_PRIORITY_SCOPE_MISMATCH, "catalog packs use priority 0");
      }
    } else if (manifest.role === "supplement") {
      if (manifest.scope !== "system") {
        add(CODES.MANIFEST_SCOPE_NOT_ALLOWED, "a supplement pack is system-scope");
      } else if (!(priority >= 100 && priority <= 199)) {
        add(CODES.MANIFEST_PRIORITY_SCOPE_MISMATCH, "supplement packs use priority 100-199");
      }
    } else if (manifest.role === "overlay") {
      if (manifest.scope !== "tenant") {
        add(CODES.MANIFEST_SCOPE_NOT_ALLOWED, "an overlay pack is tenant-scope");
      } else if (!(priority >= 200 && priority <= 999)) {
        add(CODES.MANIFEST_PRIORITY_SCOPE_MISMATCH, "overlay packs use priority 200-999");
      }
    }
  }
  if (manifest.min_app_version !== undefined && !SEMVER_RE.test(manifest.min_app_version)) {
    add(CODES.MANIFEST_INVALID, "min_app_version must be semver");
  }
  if (manifest.description !== undefined && (typeof manifest.description !== "string" || manifest.description.length > 500)) {
    add(CODES.MANIFEST_INVALID, "description must be a string of at most 500 chars");
  }
  if (manifest.replaces !== undefined) {
    if (!Array.isArray(manifest.replaces) || manifest.replaces.length > 500) {
      add(CODES.MANIFEST_REPLACES_INVALID, "replaces must be an array of at most 500 keys");
    } else {
      for (const key of manifest.replaces) {
        if (typeof key !== "string" || !REPLACE_RE.test(key)) {
          add(CODES.MANIFEST_REPLACES_INVALID, `replaces entry '${key}' must be a key body (no ':')`);
        }
      }
    }
  }

  if (manifest.notices !== undefined) {
    if (!Array.isArray(manifest.notices) || manifest.notices.length === 0 || manifest.notices.length > 20) {
      add(CODES.MANIFEST_INVALID, "notices must be a non-empty array (max 20)");
    } else {
      const seenNotices = new Set();
      for (const entry of manifest.notices) {
        if (!isPlainObject(entry) || Object.keys(entry).length !== 2 || !("path" in entry) || !("sha256" in entry)) {
          add(CODES.MANIFEST_INVALID, "notice entries are exactly {path, sha256}");
          continue;
        }
        if (!isSafeRelativePath(entry.path) || entry.path.startsWith("items/")) {
          add(CODES.PATH_TRAVERSAL, `unsafe notice path '${entry.path}'`);
        }
        if (seenNotices.has(entry.path)) add(CODES.MANIFEST_INVALID, `duplicate notice path '${entry.path}'`);
        seenNotices.add(entry.path);
        if (typeof entry.sha256 !== "string" || !HEX64.test(entry.sha256)) {
          add(CODES.MANIFEST_INVALID, `notice sha256 for '${entry.path}' must be 64 lowercase hex`);
        }
      }
    }
  }

  if (manifest.third_party !== undefined) {
    if (!Array.isArray(manifest.third_party) || manifest.third_party.length === 0 || manifest.third_party.length > 20) {
      add(CODES.MANIFEST_INVALID, "third_party must be a non-empty array (max 20)");
    } else {
      for (const entry of manifest.third_party) {
        if (!isPlainObject(entry) || Object.keys(entry).length !== 3 || !("system" in entry) || !("license" in entry) || !("notice" in entry)) {
          add(CODES.MANIFEST_INVALID, "third_party entries are exactly {system, license, notice}");
          continue;
        }
        if (typeof entry.system !== "string" || !/^[a-z][a-z0-9-]{1,63}$/.test(entry.system)) {
          add(CODES.MANIFEST_INVALID, `third_party system '${entry.system}' must be kebab-case`);
        }
        // The pack's own `license` must be redistributable (the allowlist above);
        // a third party's licence is upstream fact, not our choice — the app
        // manifest contract types it as a plain string. Accept the licence text
        // (1-120 printable chars) so a pack can state "LOINC License" or a
        // public-domain notice instead of forcing it into our allowlist.
        const upstream = typeof entry.license === "string" ? entry.license.trim() : "";
        if (!upstream || upstream.length > 120 || /[\u0000-\u001f\u007f]/.test(upstream)) {
          add(CODES.MANIFEST_INVALID, "third_party license must be the upstream licence text (1-120 printable chars)");
        }
        if (!isSafeRelativePath(entry.notice) || entry.notice.startsWith("items/")) {
          add(CODES.PATH_TRAVERSAL, `unsafe third_party notice '${entry.notice}'`);
        }
      }
    }
  }

  const files = manifest.item_files;
  if (!Array.isArray(files) || files.length === 0) {
    add(CODES.MANIFEST_INVALID, "item_files must be a non-empty array");
    return findings;
  }
  const seen = new Set();
  for (const entry of files) {
    if (!isPlainObject(entry)) {
      add(CODES.MANIFEST_INVALID, "item_files entries must be objects");
      continue;
    }
    if (Object.keys(entry).length !== 2 || !("path" in entry) || !("sha256" in entry)) {
      add(CODES.MANIFEST_INVALID, "item_files entries are exactly {path, sha256}");
      continue;
    }
    if (!isSafeRelativePath(entry.path)) {
      const absolute = typeof entry.path === "string" && (entry.path.startsWith("/") || /^[A-Za-z]:/.test(entry.path));
      add(
        absolute ? CODES.PATH_ABSOLUTE : CODES.PATH_TRAVERSAL,
        `unsafe item path '${entry.path}'`
      );
    }
    if (isSafeRelativePath(entry.path) && !entry.path.startsWith("items/")) {
      add(CODES.ITEM_PATH_INVALID, `item path '${entry.path}' must live under items/`);
    }
    if (seen.has(entry.path)) {
      add(CODES.MANIFEST_INVALID, `duplicate item path '${entry.path}'`);
    }
    seen.add(entry.path);
    if (typeof entry.sha256 !== "string" || !HEX64.test(entry.sha256)) {
      add(CODES.MANIFEST_INVALID, `sha256 for '${entry.path}' must be 64 lowercase hex`);
    }
  }
  return findings;
}

export function packDigest(manifest, files) {
  const hash = canonicalBytes(manifest);
  const chunks = [hash];
  const byPath = new Map(files.map((file) => [file.path, file.bytes]));
  for (const entry of manifest.item_files || []) {
    const bytes = byPath.get(entry.path);
    if (!bytes) throw new Error(`missing bytes for ${entry.path}`);
    chunks.push(Buffer.from("\0", "utf8"), Buffer.from(entry.path, "utf8"), Buffer.from("\0", "utf8"), bytes);
  }
  const h = sha256Hex(Buffer.concat(chunks));
  return { hex: h, wire: wireDigest(h) };
}

export function packDigestHex(manifest, files) {
  return packDigest(manifest, files).hex;
}

export function deriveManifest(manifest) {
  const derived = JSON.parse(JSON.stringify(manifest));
  derived.scope = "system";
  derived.priority = 0;
  return derived;
}

export function normalizeDigest(value) {
  return bareDigest(value);
}

export function isWireOrBare(value) {
  return WIRE.test(value) || HEX64.test(value);
}
