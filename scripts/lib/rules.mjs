import { CODES, finding } from "./errors.mjs";
import { LICENSE_ALLOWLIST, isPlainObject } from "./manifest.mjs";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const SECRET_VALUE = /(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{16,}|Bearer\s+[A-Za-z0-9._-]{20,})/;
const TIMESTAMP_KEY = /^(created_at|updated_at|generated_at|seeded_at|exported_at|built_at|last_updated|last_modified|timestamp)$/i;
const LICENSED_SYSTEMS = ["snomed", "snomedct", "snomed-ct", "icd10cm", "icd10", "icd-10", "loinc", "rxnorm", "atc", "cvx", "hl7", "ncit", "mondo", "doid", "uberon", "maxo", "hpo"];
const VINTAGE = /^\d{4}-\d{2}-\d{2}$/;

export function validateRuleset(ruleset) {
  const findings = [];
  const add = (message) => findings.push(finding(CODES.RULES_INVALID, "rules", message));
  if (!isPlainObject(ruleset)) return [finding(CODES.RULES_INVALID, "rules", "ruleset must be an object")];
  if (ruleset.contract !== "seed-repo-rules") add("contract must be 'seed-repo-rules'");
  if (ruleset.schema !== 1) add("schema must be 1");
  if (typeof ruleset.product !== "string" || !ruleset.product) add("product is required");
  if (!isPlainObject(ruleset.formats)) {
    add("formats must be an object");
    return findings;
  }
  const FORMAT_KEYS = new Set([
    "format_version", "seed_key", "required", "properties", "required_if",
    "object_arrays", "derived_key", "refs", "caps", "unknown_keys",
    "licensed_terms", "envelope_required",
  ]);
  const RULE_KEYS = new Set([
    "type", "enum", "minimum", "maximum", "minLength", "maxLength", "pattern", "maxItems",
  ]);
  for (const [name, format] of Object.entries(ruleset.formats)) {
    if (!isPlainObject(format)) {
      add(`format '${name}' must be an object`);
      continue;
    }
    for (const key of Object.keys(format)) {
      if (!FORMAT_KEYS.has(key)) add(`format '${name}' has an unknown key '${key}'`);
    }
    for (const [prop, rule] of Object.entries(format.properties || {})) {
      for (const key of Object.keys(rule || {})) {
        if (!RULE_KEYS.has(key)) add(`format '${name}' property '${prop}' has an unknown rule key '${key}'`);
      }
    }
    if (!Number.isInteger(format.format_version) || format.format_version < 1) {
      add(`format '${name}' format_version must be a positive integer`);
    }
    const prefix = format.seed_key?.prefix;
    const prefixes = Array.isArray(prefix) ? prefix : [prefix];
    if (!prefixes.length || !prefixes.every((value) => typeof value === "string" && value.endsWith(":"))) {
      add(`format '${name}' seed_key.prefix must be a string (or array of strings) ending with ':'`);
    }
    if (format.unknown_keys !== undefined && !["reject", "tolerate"].includes(format.unknown_keys)) {
      add(`format '${name}' unknown_keys must be reject|tolerate`);
    }
    if (format.licensed_terms) {
      for (const key of ["fields", "system_field", "attribution_field"]) {
        if (!(key in format.licensed_terms)) add(`format '${name}' licensed_terms.${key} is required`);
      }
      if (format.licensed_terms.systems !== undefined && !Array.isArray(format.licensed_terms.systems)) {
        add(`format '${name}' licensed_terms.systems must be an array`);
      }
    }
  }
  return findings;
}

function typeOk(type, value) {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "string[]":
      return Array.isArray(value) && value.every((entry) => typeof entry === "string");
    case "integer":
      return Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "object":
      return isPlainObject(value);
    case "array":
      return Array.isArray(value);
    default:
      return true;
  }
}

function scanText(text, path, findings) {
  if (EMAIL.test(text) || /"\s*(tenant_id|patient_id|email|phone|national_id|ssn|iban)\s*"\s*:/i.test(text)) {
    findings.push(finding(CODES.PERSONAL_DATA_SHAPED, path, "personal-data-shaped value"));
  }
  if (SECRET_VALUE.test(text) || /"\s*[a-z0-9_-]*(api[_-]?key|secret|token|password)\s*"\s*:/i.test(text)) {
    findings.push(finding(CODES.SECRET_SHAPED, path, "secret-shaped value"));
  }
}

function checkScalar(rule, value, path, key, findings) {
  if (rule.type && !typeOk(rule.type, value)) {
    findings.push(finding(CODES.KEY_TYPE, path, `${key} must be ${rule.type}`));
    return;
  }
  if (rule.enum && !rule.enum.includes(value)) {
    findings.push(finding(CODES.KEY_ENUM, path, `${key} must be one of ${rule.enum.join(", ")}`));
  }
  if (typeof value === "number") {
    if (rule.minimum !== undefined && value < rule.minimum) {
      findings.push(finding(CODES.KEY_RANGE, path, `${key} < ${rule.minimum}`));
    }
    if (rule.maximum !== undefined && value > rule.maximum) {
      findings.push(finding(CODES.KEY_RANGE, path, `${key} > ${rule.maximum}`));
    }
  }
  if (typeof value === "string") {
    if (rule.minLength !== undefined && value.length < rule.minLength) {
      findings.push(finding(CODES.KEY_PATTERN, path, `${key} shorter than ${rule.minLength}`));
    }
    if (rule.maxLength !== undefined && value.length > rule.maxLength) {
      findings.push(finding(CODES.KEY_PATTERN, path, `${key} longer than ${rule.maxLength}`));
    }
    if (rule.pattern && !new RegExp(rule.pattern).test(value)) {
      findings.push(finding(CODES.KEY_PATTERN, path, `${key} does not match ${rule.pattern}`));
    }
  }
  if (Array.isArray(value) && rule.maxItems !== undefined && value.length > rule.maxItems) {
    findings.push(finding(CODES.KEY_RANGE, path, `${key} has more than ${rule.maxItems} entries`));
  }
}

function normalizedSystem(raw, allowed) {
  const value = String(raw ?? "").toLowerCase();
  return allowed.find((name) => value === name || value.includes(name)) || value;
}

export function checkPackItems({ files, ruleset, adapter, publicPack = true, manifest = null }) {
  const findings = [];
  const seen = new Map();
  const refs = [];
  const counts = new Map();
  const formatsSeen = new Set();

  for (const file of files) {
    let doc;
    try {
      doc = JSON.parse(file.bytes.toString("utf8"));
    } catch (error) {
      findings.push(finding(CODES.ENVELOPE_INVALID, file.path, `invalid JSON: ${error.message}`));
      continue;
    }
    const meta = doc && doc.metadata;
    if (!isPlainObject(meta) || typeof meta.format !== "string" || !Number.isInteger(meta.format_version)) {
      findings.push(finding(CODES.ENVELOPE_INVALID, file.path, "metadata.format + metadata.format_version are required"));
      continue;
    }
    if (meta.license !== undefined && !LICENSE_ALLOWLIST.includes(meta.license)) {
      findings.push(finding(CODES.ENVELOPE_INVALID, file.path, `metadata.license '${meta.license}' is not allowed`));
    }
    if (manifest && meta.license !== undefined && meta.license !== manifest.license) {
      findings.push(
        finding(CODES.ENVELOPE_INVALID, file.path, `metadata.license '${meta.license}' != manifest license '${manifest.license}'`)
      );
    }
    if (meta.item_type !== undefined && meta.item_type !== meta.format) {
      findings.push(finding(CODES.ENVELOPE_INVALID, file.path, `metadata.item_type '${meta.item_type}' != format '${meta.format}'`));
    }
    for (const key of Object.keys(meta)) {
      if (TIMESTAMP_KEY.test(key)) {
        findings.push(finding(CODES.TIMESTAMP_IN_ITEM, file.path, `metadata key '${key}' makes content non-deterministic`));
      }
    }
    if (meta.dataset_vintage !== undefined && !VINTAGE.test(String(meta.dataset_vintage))) {
      findings.push(finding(CODES.ENVELOPE_INVALID, file.path, "metadata.dataset_vintage must be YYYY-MM-DD"));
    }
    if (publicPack && meta.source_scope === "tenant-template") {
      findings.push(finding(CODES.TENANT_TEMPLATE_MARKER, file.path, "tenant-template export cannot be published"));
    }
    scanText(JSON.stringify(meta), file.path, findings);
    if (!Array.isArray(doc.items) || doc.items.length === 0) {
      findings.push(finding(CODES.ENVELOPE_INVALID, file.path, "items must be a non-empty array"));
      continue;
    }

    const format = ruleset.formats[meta.format];
    if (!format) {
      findings.push(finding(CODES.FORMAT_UNKNOWN, file.path, `format '${meta.format}' is not declared for ${ruleset.product}`));
      continue;
    }
    formatsSeen.add(meta.format);
    for (const key of format.envelope_required || []) {
      if (meta[key] === undefined) {
        findings.push(finding(CODES.ENVELOPE_REQUIRED_KEY, file.path, `metadata.${key} is required for '${meta.format}'`));
      }
    }
    if (meta.format_version > format.format_version) {
      findings.push(
        finding(CODES.FORMAT_VERSION_UNSUPPORTED, file.path, `format_version ${meta.format_version} is newer than the supported ${format.format_version}`)
      );
      continue;
    }
    if (meta.format_version !== format.format_version) {
      findings.push(
        finding(CODES.FORMAT_VERSION_MISMATCH, file.path, `format_version ${meta.format_version} != declared ${format.format_version}`)
      );
    }

    counts.set(meta.format, (counts.get(meta.format) || 0) + doc.items.length);
    for (const item of doc.items) {
      if (!isPlainObject(item)) {
        findings.push(finding(CODES.ENVELOPE_INVALID, file.path, "items must be objects"));
        continue;
      }
      const at = `${file.path}#${item.seed_key || "(no seed_key)"}`;
      if (typeof item.seed_key !== "string" || !item.seed_key) {
        findings.push(finding(CODES.SEED_KEY_INVALID, file.path, "seed_key is required"));
        continue;
      }
      const prefixes = Array.isArray(format.seed_key.prefix) ? format.seed_key.prefix : [format.seed_key.prefix];
      if (!prefixes.some((prefix) => item.seed_key.startsWith(prefix))) {
        findings.push(finding(CODES.SEED_KEY_PREFIX, at, `seed_key must start with one of ${prefixes.join(", ")}`));
      }
      if (format.seed_key.pattern && !new RegExp(format.seed_key.pattern).test(item.seed_key)) {
        findings.push(finding(CODES.SEED_KEY_INVALID, at, `seed_key does not match ${format.seed_key.pattern}`));
      }
      if (seen.has(item.seed_key)) {
        findings.push(finding(CODES.DUPLICATE_SEED_KEY, at, `duplicate of ${seen.get(item.seed_key)}`));
      } else {
        seen.set(item.seed_key, at);
      }

      for (const key of Object.keys(item)) {
        if (TIMESTAMP_KEY.test(key)) {
          findings.push(finding(CODES.TIMESTAMP_IN_ITEM, at, `key '${key}' makes content non-deterministic`));
        }
      }

      const known = new Set([
        ...(format.required || []),
        ...Object.keys(format.properties || {}),
        ...Object.keys(format.object_arrays || {}),
        ...(format.refs || []).map((ref) => ref.field),
      ]);
      if (format.licensed_terms) {
        for (const key of format.licensed_terms.fields || []) known.add(key);
        known.add(format.licensed_terms.system_field);
        if (format.licensed_terms.code_field) known.add(format.licensed_terms.code_field);
        known.add(format.licensed_terms.attribution_field);
      }
      if (format.unknown_keys === "reject") {
        for (const key of Object.keys(item)) {
          if (!known.has(key) && key !== "seed_key") {
            findings.push(finding(CODES.UNKNOWN_KEY, at, `unknown key '${key}'`));
          }
        }
      }

      for (const key of format.required || []) {
        if (!(key in item) || item[key] === null) {
          findings.push(finding(CODES.REQUIRED_KEY_MISSING, at, `missing required key '${key}'`));
        }
      }
      for (const [key, rule] of Object.entries(format.properties || {})) {
        if (key in item && item[key] !== undefined) checkScalar(rule, item[key], at, key, findings);
      }
      for (const rule of format.required_if || []) {
        if (item[rule.field] === rule.equals) {
          for (const key of rule.require || []) {
            if (!(key in item) || item[key] === null) {
              findings.push(finding(CODES.REQUIRED_IF, at, `'${key}' is required when ${rule.field}=${JSON.stringify(rule.equals)}`));
            }
          }
          for (const key of rule.forbid || []) {
            if (key in item && item[key] !== null) {
              findings.push(finding(CODES.FORBIDDEN_IF, at, `'${key}' is forbidden when ${rule.field}=${JSON.stringify(rule.equals)}`));
            }
          }
        }
      }
      for (const [key, rule] of Object.entries(format.object_arrays || {})) {
        const value = item[key];
        if (value === undefined) continue;
        if (!Array.isArray(value)) {
          findings.push(finding(CODES.KEY_TYPE, at, `${key} must be an array`));
          continue;
        }
        if (rule.max_items !== undefined && value.length > rule.max_items) {
          findings.push(finding(CODES.OBJECT_ARRAY, at, `${key} has more than ${rule.max_items} entries`));
        }
        value.forEach((entry, index) => {
          const atEntry = `${at}/${key}[${index}]`;
          if (!isPlainObject(entry)) {
            findings.push(finding(CODES.OBJECT_ARRAY, atEntry, "entry must be an object"));
            return;
          }
          for (const required of rule.required || []) {
            if (!(required in entry)) {
              findings.push(finding(CODES.OBJECT_ARRAY, atEntry, `missing '${required}'`));
            }
          }
          for (const [prop, propRule] of Object.entries(rule.properties || {})) {
            if (prop in entry) checkScalar(propRule, entry[prop], atEntry, prop, findings);
          }
        });
      }
      for (const derived of format.derived_key || []) {
        const expected = derived.template.replace(/\$\{([a-z_]+)\}/g, (_, field) => String(item[field] ?? ""));
        if (item.seed_key !== expected) {
          findings.push(finding(CODES.DERIVED_KEY_MISMATCH, at, `seed_key must be '${expected}'`));
        }
      }
      for (const ref of format.refs || []) {
        const value = item[ref.field];
        if (value === undefined) continue;
        const entries = Array.isArray(value) ? value : [value];
        for (const entry of entries) {
          if (typeof entry !== "string") continue;
          if (!entry.startsWith(ref.target_prefix)) {
            findings.push(finding(CODES.SEED_KEY_PREFIX, at, `${ref.field} must reference '${ref.target_prefix}' keys`));
          }
          if (ref.must_resolve) {
            const resolved = ref.resolve === "body" ? `${ref.target_prefix}${entry}` : entry;
            refs.push({ at, key: resolved });
          }
        }
      }
      if (format.licensed_terms) {
        const licensed = format.licensed_terms;
        const allowedSystems = licensed.systems || LICENSED_SYSTEMS;
        const system = normalizedSystem(item[licensed.system_field], allowedSystems);
        const hasTerm = (licensed.fields || []).some((field) => item[field] !== undefined);
        if (hasTerm && allowedSystems.includes(system)) {
          const attribution = item[licensed.attribution_field];
          const allowed =
            (licensed.attributions && licensed.attributions[system]) || licensed.allowed_attribution;
          const ok =
            typeof attribution === "string" &&
            attribution.length > 0 &&
            (!allowed || allowed.includes(attribution));
          if (!ok) {
            findings.push(
              finding(CODES.LICENSED_TERM_UNATTRIBUTED, at, `licensed '${system}' term requires ${licensed.attribution_field}`)
            );
          }
        }
        for (const mapping of (licensed.mapping_field ? item[licensed.mapping_field] || [] : [])) {
          if (!isPlainObject(mapping)) continue;
          const mapSystem = normalizedSystem(mapping.system, allowedSystems);
          if (!allowedSystems.includes(mapSystem)) continue;
          const attribution = mapping.attribution || item[licensed.attribution_field];
          if (typeof attribution !== "string" || attribution.length === 0) {
            findings.push(finding(CODES.LICENSED_TERM_UNATTRIBUTED, at, `mapping '${mapSystem}' requires an attribution`));
          }
        }
      }
      scanText(JSON.stringify(item), at, findings);
      if (typeof adapter === "function") {
        for (const itemFinding of adapter({ item, format: meta.format, path: at, index: doc.items.indexOf(item) }) || []) {
          findings.push(itemFinding);
        }
      }
    }
  }

  for (const [formatName, count] of counts) {
    const cap = ruleset.formats[formatName]?.caps?.max_items;
    if (cap !== undefined && count > cap) {
      findings.push(finding(CODES.ITEM_CAP, `items/${formatName}`, `${count} items exceed the cap of ${cap}`));
    }
  }
  for (const ref of refs) {
    if (!seen.has(ref.key)) {
      findings.push(finding(CODES.REF_UNRESOLVED, ref.at, `reference '${ref.key}' is not provided by this pack`));
    }
  }
  return { findings, formatsSeen: [...formatsSeen] };
}
