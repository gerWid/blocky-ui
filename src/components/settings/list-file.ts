const commentPrefixPattern = /^[#\s]+/u;
const tokenPattern = /^\S+$/u;
const lineBreakPattern = /\r?\n/u;

export interface ListEntry {
  /** Line index in the file. */
  line: number;
  value: string;
  enabled: boolean;
}

/**
 * Lines with a single domain or pattern are entries. A line holding only a
 * commented-out entry, such as "#ads.example.com", is a disabled entry; other
 * comments and blank lines are kept as they are.
 */
function parseEntry(line: string, index: number): ListEntry | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }
  if (!trimmed.startsWith("#")) {
    return tokenPattern.test(trimmed)
      ? { line: index, value: trimmed, enabled: true }
      : null;
  }
  const value = trimmed.replace(commentPrefixPattern, "");
  return value && tokenPattern.test(value) && looksLikeEntry(value)
    ? { line: index, value, enabled: false }
    : null;
}

function looksLikeEntry(value: string) {
  return value.includes(".") || value.startsWith("/") || value.includes("*");
}

export function splitLines(content: string) {
  const lines = content.split(lineBreakPattern);
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

export function joinLines(lines: readonly string[]) {
  return lines.length ? `${lines.join("\n")}\n` : "";
}

export function listEntries(lines: readonly string[]) {
  return lines.flatMap((line, index) => parseEntry(line, index) ?? []);
}

export function setEnabled(
  lines: readonly string[],
  entry: ListEntry,
  enabled: boolean,
) {
  return lines.map((line, index) => {
    if (index !== entry.line) {
      return line;
    }
    return enabled ? entry.value : `#${entry.value}`;
  });
}

export function removeLine(lines: readonly string[], index: number) {
  return lines.filter((_, current) => current !== index);
}

/** Adds an entry, or enables it if it is only commented out. */
export function addEntry(lines: readonly string[], value: string) {
  const entries = listEntries(lines);
  if (entries.some((entry) => entry.enabled && entry.value === value)) {
    return lines;
  }
  const disabled = entries.find((entry) => entry.value === value);
  return disabled ? setEnabled(lines, disabled, true) : [...lines, value];
}

export function isEntry(value: string) {
  return tokenPattern.test(value.trim());
}
