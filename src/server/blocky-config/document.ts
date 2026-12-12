import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Document } from "yaml";
import { isMap, isNode, isScalar, isSeq, parseDocument } from "yaml";

/** Shown instead of secrets, such as the query log database password. */
export const SECRET_PLACEHOLDER = "••••••••";

const databaseLogTypes = new Set(["mysql", "postgresql", "timescale"]);
const trailingNewlinesPattern = /\n+$/u;

export class BlockyConfigError extends Error {
  readonly code:
    | "invalid-yaml"
    | "invalid-config"
    | "conflict"
    | "not-found"
    | "forbidden"
    | "restart-failed"
    | "rolled-back"
    | "docker";

  constructor(
    code: BlockyConfigError["code"],
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.code = code;
  }
}

export type BlockyConfigValues = Record<string, unknown>;

export function hashContent(content: string) {
  return createHash("sha256").update(content).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function parseBlockyDocument(text: string) {
  const document = parseDocument(text, {
    prettyErrors: true,
    logLevel: "silent",
  });
  const [error] = document.errors;
  if (error) {
    throw new BlockyConfigError("invalid-yaml", error.message);
  }
  return document;
}

export function documentValues(document: Document): BlockyConfigValues {
  const value: unknown = document.toJS({ maxAliasCount: 100 });
  if (value === null || value === undefined) {
    return {};
  }
  if (!isRecord(value)) {
    throw new BlockyConfigError(
      "invalid-config",
      "The Blocky configuration must be a YAML mapping.",
    );
  }
  return value;
}

export function stringifyDocument(document: Document) {
  return `${document.toString({ lineWidth: 0 }).replace(trailingNewlinesPattern, "")}\n`;
}

function secretPaths(values: BlockyConfigValues) {
  const paths: string[][] = [
    ["redis", "password"],
    ["redis", "sentinelPassword"],
  ];
  const { queryLog } = values;
  if (
    isRecord(queryLog) &&
    typeof queryLog.type === "string" &&
    databaseLogTypes.has(queryLog.type)
  ) {
    paths.push(["queryLog", "target"]);
  }
  return paths;
}

function getPath(values: unknown, path: readonly string[]) {
  let node = values;
  for (const key of path) {
    if (!isRecord(node)) {
      return;
    }
    node = node[key];
  }
  return node;
}

function setPath(values: unknown, path: readonly string[], value: unknown) {
  let node = values;
  for (const key of path.slice(0, -1)) {
    if (!isRecord(node)) {
      return;
    }
    node = node[key];
  }
  const last = path.at(-1);
  if (isRecord(node) && last !== undefined) {
    node[last] = value;
  }
}

/** Replaces secrets with a placeholder before values leave the server. */
export function maskSecrets(values: BlockyConfigValues): BlockyConfigValues {
  const masked = structuredClone(values);
  for (const path of secretPaths(values)) {
    const value = getPath(masked, path);
    if (typeof value === "string" && value) {
      setPath(masked, path, SECRET_PLACEHOLDER);
    }
  }
  return masked;
}

/** Puts unchanged secrets back where the client returned the placeholder. */
export function restoreSecrets(
  next: BlockyConfigValues,
  current: BlockyConfigValues,
): BlockyConfigValues {
  const restored = structuredClone(next);
  for (const path of [...secretPaths(current), ...secretPaths(restored)]) {
    if (getPath(restored, path) === SECRET_PLACEHOLDER) {
      setPath(restored, path, getPath(current, path));
    }
  }
  return restored;
}

function nodeValue(document: Document, node: unknown) {
  return isNode(node) ? node.toJS(document) : node;
}

function keyName(key: unknown) {
  return String(isScalar(key) ? key.value : key);
}

/**
 * Applies new values to the existing nodes so comments, key order and scalar
 * styles of untouched settings survive.
 */
function updateNode(document: Document, node: unknown, next: unknown): unknown {
  if (isDeepStrictEqual(nodeValue(document, node), next)) {
    return node;
  }
  if (isMap(node) && isRecord(next)) {
    node.items = node.items.filter((pair) =>
      Object.hasOwn(next, keyName(pair.key)),
    );
    const existing = new Set<string>();
    for (const pair of node.items) {
      const key = keyName(pair.key);
      existing.add(key);
      pair.value = updateNode(document, pair.value, next[key]);
    }
    for (const [key, value] of Object.entries(next)) {
      if (!existing.has(key)) {
        node.items.push(document.createPair(key, value));
      }
    }
    return node;
  }
  if (isSeq(node) && Array.isArray(next)) {
    node.items = node.items
      .slice(0, next.length)
      .map((item, index) => updateNode(document, item, next[index]));
    for (const value of next.slice(node.items.length)) {
      node.items.push(document.createNode(value));
    }
    return node;
  }
  if (isScalar(node) && (next === null || typeof next !== "object")) {
    node.value = next;
    return node;
  }
  return document.createNode(next);
}

export function applyValues(document: Document, next: BlockyConfigValues) {
  const contents = updateNode(document, document.contents, next);
  document.contents = isNode(contents) ? contents : document.createNode(next);
}

/** Masks secrets in the YAML text shown in the raw editor. */
export function maskedText(text: string) {
  const document = parseBlockyDocument(text);
  const values = documentValues(document);
  for (const path of secretPaths(values)) {
    const node = document.getIn(path, true);
    if (isScalar(node) && typeof node.value === "string" && node.value) {
      node.value = SECRET_PLACEHOLDER;
    }
  }
  return stringifyDocument(document);
}

/** Restores secrets in YAML text returned from the raw editor. */
export function unmaskText(text: string, currentText: string) {
  const document = parseBlockyDocument(text);
  const current = documentValues(parseBlockyDocument(currentText));
  for (const path of [
    ...secretPaths(current),
    ...secretPaths(documentValues(document)),
  ]) {
    const node = document.getIn(path, true);
    if (isScalar(node) && node.value === SECRET_PLACEHOLDER) {
      node.value = getPath(current, path);
    }
  }
  return document;
}
