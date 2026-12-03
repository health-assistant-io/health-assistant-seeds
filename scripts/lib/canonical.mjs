import { createHash } from "node:crypto";

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = canonical(value[key]);
    return out;
  }
  return value;
}

export function canonicalJson(value) {
  return JSON.stringify(canonical(value));
}

export function canonicalBytes(value) {
  return Buffer.from(canonicalJson(value), "utf8");
}

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function sha256File(bytes) {
  return sha256Hex(bytes);
}

export function wireDigest(hex) {
  return `sha256:${hex}`;
}

export function bareDigest(value) {
  if (typeof value !== "string") return "";
  return value.startsWith("sha256:") ? value.slice(7) : value;
}

export const HEX64 = /^[0-9a-f]{64}$/;
export const WIRE = /^sha256:[0-9a-f]{64}$/;
