import {
  mkdir,
  readdir,
  readFile,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, posix } from "node:path";
import { BlockyConfigError } from "~/server/blocky-config/document";
import type { BlockyConfigAccess } from "~/server/config/schema";

const backupSuffix = ".bak";
const backupTimestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z(?:-\d+)?$/u;
const unsafeNameCharacters = /[^a-zA-Z0-9._-]+/gu;
const edgeSeparators = /^_+|_+$/gu;
const trailingSlash = /\/+$/u;

/** Translates a path inside the Blocky container into a path BlockyUI can open. */
export function mapBlockyPath(
  path: string,
  pathMap: BlockyConfigAccess["pathMap"],
) {
  if (!path.startsWith("/")) {
    return;
  }
  const normalized = posix.normalize(path);
  let best: { from: string; to: string } | undefined;
  for (const [from, to] of Object.entries(pathMap)) {
    const prefix = posix.normalize(from).replace(trailingSlash, "") || "/";
    const matches =
      normalized === prefix ||
      normalized.startsWith(prefix === "/" ? "/" : `${prefix}/`);
    if (matches && (!best || prefix.length > best.from.length)) {
      best = { from: prefix, to };
    }
  }
  if (!best) {
    return;
  }
  return posix.join(best.to, normalized.slice(best.from.length));
}

export function backupDirectory(access: BlockyConfigAccess) {
  return (
    access.backupDirectory ?? join(dirname(access.file), "blocky-ui-backups")
  );
}

/** File name prefix for backups; derived from the path Blocky uses. */
export function backupName(path: string) {
  return (
    path.replace(unsafeNameCharacters, "_").replace(edgeSeparators, "") ||
    basename(path)
  );
}

export async function readOptionalFile(path: string) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return;
    }
    // biome-ignore lint/style/useErrorCause: Source errors may expose file contents.
    throw new BlockyConfigError("forbidden", `Cannot read ${path}.`);
  }
}

const locks = new Map<string, Promise<unknown>>();

/** Runs file updates one after another for each path. */
export function withFileLock<T>(path: string, task: () => Promise<T>) {
  const previous = locks.get(path) ?? Promise.resolve();
  const next = previous.then(task, task);
  const settled = next.catch(() => undefined);
  locks.set(path, settled);
  settled.then(() => {
    if (locks.get(path) === settled) {
      locks.delete(path);
    }
  });
  return next;
}

export async function listBackups(directory: string, name: string) {
  let entries: string[];
  try {
    entries = await readdir(directory);
  } catch {
    return [];
  }
  const prefix = `${name}.`;
  const backups = entries
    .filter((entry) => entry.startsWith(prefix) && entry.endsWith(backupSuffix))
    .map((entry) => ({
      id: entry,
      stamp: entry.slice(prefix.length, -backupSuffix.length),
    }))
    .filter((entry) => backupTimestampPattern.test(entry.stamp))
    .sort((a, b) => b.stamp.localeCompare(a.stamp));
  return Promise.all(
    backups.map(async (entry) => {
      const details = await stat(join(directory, entry.id));
      return {
        id: entry.id,
        createdAt: details.mtime,
        size: details.size,
      };
    }),
  );
}

export async function readBackup(directory: string, name: string, id: string) {
  const backups = await listBackups(directory, name);
  if (!backups.some((backup) => backup.id === id)) {
    throw new BlockyConfigError("not-found", "This backup does not exist.");
  }
  return readFile(join(directory, id), "utf8");
}

async function createBackup(
  directory: string,
  name: string,
  content: string,
  keep: number,
) {
  await mkdir(directory, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-").replace(".", "-");
  const existing = new Set(
    (await listBackups(directory, name)).map((entry) => entry.id),
  );
  let id = `${name}.${stamp}${backupSuffix}`;
  for (let suffix = 1; existing.has(id); suffix += 1) {
    id = `${name}.${stamp}-${suffix}${backupSuffix}`;
  }
  // Backups can contain secrets such as database passwords.
  await writeFile(join(directory, id), content, { mode: 0o600 });
  const backups = await listBackups(directory, name);
  await Promise.all(
    backups.slice(keep).map((backup) => unlink(join(directory, backup.id))),
  );
}

/**
 * Saves the current content as a backup, then overwrites the file in place so
 * Docker bind mounts of single files keep pointing at it.
 */
export async function writeWithBackup(options: {
  path: string;
  content: string;
  previous: string | undefined;
  backupDirectory: string;
  backupName: string;
  keep: number;
}) {
  if (options.previous !== undefined) {
    await createBackup(
      options.backupDirectory,
      options.backupName,
      options.previous,
      options.keep,
    );
  }
  try {
    await writeFile(options.path, options.content, "utf8");
  } catch {
    // biome-ignore lint/style/useErrorCause: Source errors may expose file contents.
    throw new BlockyConfigError(
      "forbidden",
      `Cannot write ${options.path}. Check that BlockyUI may write to this file.`,
    );
  }
}
