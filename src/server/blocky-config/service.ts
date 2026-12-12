import { basename } from "node:path";
import ky from "ky";
import {
  readContainerState,
  restartContainer,
} from "~/server/blocky-config/docker";
import type { BlockyConfigValues } from "~/server/blocky-config/document";
import {
  applyValues,
  BlockyConfigError,
  documentValues,
  hashContent,
  maskedText,
  maskSecrets,
  parseBlockyDocument,
  restoreSecrets,
  SECRET_PLACEHOLDER,
  stringifyDocument,
  unmaskText,
} from "~/server/blocky-config/document";
import {
  backupDirectory,
  backupName,
  listBackups,
  mapBlockyPath,
  readBackup,
  readOptionalFile,
  withFileLock,
  writeWithBackup,
} from "~/server/blocky-config/files";
import { checkBlockyConfiguration } from "~/server/blocky-config/schema";
import type { BlockyConfigAccess, Configuration } from "~/server/config/schema";

const POLL_INTERVAL_MS = 2000;
const lineBreakPattern = /[\r\n]/u;
const remotePattern = /^https?:\/\//iu;

export type ListFileKind = "allowlist" | "denylist" | "hosts";

type Server = Configuration["servers"][string];

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unknown error";
}

function isLocalSource(source: string) {
  return !(remotePattern.test(source) || lineBreakPattern.test(source));
}

/** Local list files referenced by the configuration, the only files BlockyUI may edit. */
function referencedFiles(
  values: BlockyConfigValues,
  access: BlockyConfigAccess,
) {
  const { config } = checkBlockyConfiguration(values);
  const files = new Map<
    string,
    { path: string; kinds: Set<ListFileKind>; groups: Set<string> }
  >();
  const add = (path: string, kind: ListFileKind, group?: string) => {
    if (!isLocalSource(path)) {
      return;
    }
    const entry = files.get(path) ?? {
      path,
      kinds: new Set<ListFileKind>(),
      groups: new Set<string>(),
    };
    entry.kinds.add(kind);
    if (group) {
      entry.groups.add(group);
    }
    files.set(path, entry);
  };
  for (const [kind, groups] of [
    ["allowlist", config?.blocking?.allowlists],
    ["denylist", config?.blocking?.denylists],
  ] as const) {
    for (const [group, sources] of Object.entries(groups ?? {})) {
      for (const source of sources ?? []) {
        add(source, kind, group);
      }
    }
  }
  for (const source of config?.hostsFile?.sources ?? []) {
    add(source, "hosts");
  }
  return [...files.values()].map((entry) => ({
    path: entry.path,
    kinds: [...entry.kinds],
    groups: [...entry.groups],
    editable: mapBlockyPath(entry.path, access.pathMap) !== undefined,
  }));
}

function ensureValid(values: BlockyConfigValues) {
  const { problems } = checkBlockyConfiguration(values);
  if (problems.length) {
    throw new BlockyConfigError("invalid-config", problems.join("\n"));
  }
}

export function createBlockyConfigService(configuration: Configuration) {
  function resolve(serverId: string) {
    const server = configuration.servers[serverId];
    if (!server?.blockyConfig) {
      throw new BlockyConfigError(
        "not-found",
        "Configuration editing is not set up for this server.",
      );
    }
    return {
      server,
      access: server.blockyConfig,
      api: ky.create({
        baseUrl: server.url,
        headers: server.headers,
        timeout: 5000,
        retry: 0,
      }),
    };
  }

  async function readConfigText(access: BlockyConfigAccess) {
    const text = await readOptionalFile(access.file);
    if (text === undefined) {
      throw new BlockyConfigError(
        "not-found",
        `The Blocky configuration ${access.file} does not exist.`,
      );
    }
    return text;
  }

  function assertUnchanged(content: string, hash: string) {
    if (hashContent(content) !== hash) {
      throw new BlockyConfigError(
        "conflict",
        "The file changed since it was loaded. Reload and apply your changes again.",
      );
    }
  }

  async function waitUntilHealthy(
    server: Server,
    access: BlockyConfigAccess,
    container: string,
    api: ReturnType<typeof resolve>["api"],
  ) {
    const deadline = Date.now() + access.restartTimeout * 1000;
    let lastProblem = "Blocky did not respond in time.";
    while (Date.now() < deadline) {
      // biome-ignore lint/performance/noAwaitInLoops: Each check waits before polling Blocky again.
      await wait(POLL_INTERVAL_MS);
      try {
        const state = await readContainerState(configuration.docker, container);
        if (!(state.Running || state.Restarting)) {
          throw new BlockyConfigError(
            "restart-failed",
            `Blocky stopped with exit code ${state.ExitCode}.`,
          );
        }
        if (state.Running && !state.Restarting) {
          await api.get("api/blocking/status");
          return;
        }
        lastProblem = "Blocky keeps restarting.";
      } catch (error) {
        if (
          error instanceof BlockyConfigError &&
          error.code === "restart-failed"
        ) {
          throw error;
        }
        lastProblem = `${server.name ?? "Blocky"} is not reachable yet.`;
      }
    }
    throw new BlockyConfigError("restart-failed", lastProblem);
  }

  /** Writes a new configuration, restarts Blocky and restores the old one if Blocky fails. */
  async function persistConfig(
    serverId: string,
    current: string,
    text: string,
  ) {
    const { server, access, api } = resolve(serverId);
    const result: {
      hash: string;
      changed: boolean;
      restarted: boolean;
      restartError?: string;
    } = {
      hash: hashContent(text),
      changed: text !== current,
      restarted: false,
    };
    if (!result.changed) {
      return result;
    }
    const location = {
      path: access.file,
      backupDirectory: backupDirectory(access),
      backupName: basename(access.file),
      keep: access.backups,
    };
    await writeWithBackup({ ...location, content: text, previous: current });
    const { container } = access;
    if (!container) {
      return result;
    }
    try {
      await restartContainer(configuration.docker, container);
    } catch (error) {
      return { ...result, restartError: errorMessage(error) };
    }
    try {
      await waitUntilHealthy(server, access, container, api);
    } catch (error) {
      await writeWithBackup({
        ...location,
        content: current,
        previous: undefined,
      });
      const recovered = await restartContainer(configuration.docker, container)
        .then(() => waitUntilHealthy(server, access, container, api))
        .then(
          () => true,
          () => false,
        );
      // biome-ignore lint/style/useErrorCause: The cause is passed as the third argument.
      throw new BlockyConfigError(
        "rolled-back",
        `${errorMessage(error)} The previous configuration was restored${
          recovered
            ? " and Blocky is running again."
            : ", but Blocky did not come back. Check its logs."
        }`,
        { cause: error },
      );
    }
    return { ...result, restarted: true };
  }

  function resolveListFile(
    serverId: string,
    values: BlockyConfigValues,
    path: string,
  ) {
    const { access } = resolve(serverId);
    const file = referencedFiles(values, access).find(
      (entry) => entry.path === path,
    );
    const localPath = file
      ? mapBlockyPath(file.path, access.pathMap)
      : undefined;
    if (!localPath) {
      throw new BlockyConfigError(
        "forbidden",
        "BlockyUI can only edit local list files from this configuration whose folder is listed in pathMap.",
      );
    }
    return {
      localPath,
      backupDirectory: backupDirectory(access),
      backupName: backupName(path),
      keep: access.backups,
    };
  }

  async function listFile(serverId: string, path: string) {
    const { access } = resolve(serverId);
    const values = documentValues(
      parseBlockyDocument(await readConfigText(access)),
    );
    return resolveListFile(serverId, values, path);
  }

  async function refreshLists(serverId: string) {
    try {
      await resolve(serverId).api.post("api/lists/refresh");
      return { refreshed: true, refreshError: undefined };
    } catch (error) {
      return { refreshed: false, refreshError: errorMessage(error) };
    }
  }

  async function writeListFile(
    serverId: string,
    path: string,
    content: string,
    hash?: string,
  ) {
    const file = await listFile(serverId, path);
    const normalized =
      content.endsWith("\n") || !content ? content : `${content}\n`;
    await withFileLock(file.localPath, async () => {
      const previous = await readOptionalFile(file.localPath);
      if (hash !== undefined) {
        assertUnchanged(previous ?? "", hash);
      }
      await writeWithBackup({
        path: file.localPath,
        content: normalized,
        previous,
        backupDirectory: file.backupDirectory,
        backupName: file.backupName,
        keep: file.keep,
      });
    });
    return { hash: hashContent(normalized), ...(await refreshLists(serverId)) };
  }

  return {
    async read(serverId: string) {
      const { access } = resolve(serverId);
      const text = await readConfigText(access);
      const values = documentValues(parseBlockyDocument(text));
      const { config, problems } = checkBlockyConfiguration(
        maskSecrets(values),
      );
      return {
        hash: hashContent(text),
        config,
        text: maskedText(text),
        problems,
        files: referencedFiles(values, access),
        canRestart: Boolean(access.container),
      };
    },

    saveValues(serverId: string, hash: string, values: BlockyConfigValues) {
      const { access } = resolve(serverId);
      return withFileLock(access.file, async () => {
        const current = await readConfigText(access);
        assertUnchanged(current, hash);
        const document = parseBlockyDocument(current);
        const next = restoreSecrets(values, documentValues(document));
        ensureValid(next);
        applyValues(document, next);
        return persistConfig(serverId, current, stringifyDocument(document));
      });
    },

    saveText(serverId: string, hash: string, text: string) {
      const { access } = resolve(serverId);
      return withFileLock(access.file, async () => {
        const current = await readConfigText(access);
        assertUnchanged(current, hash);
        const document = unmaskText(text, current);
        ensureValid(documentValues(document));
        const content = text.includes(SECRET_PLACEHOLDER)
          ? stringifyDocument(document)
          : text;
        return persistConfig(serverId, current, content);
      });
    },

    async restart(serverId: string) {
      const { server, access, api } = resolve(serverId);
      if (!access.container) {
        throw new BlockyConfigError(
          "docker",
          "Set blockyConfig.container to restart Blocky from BlockyUI.",
        );
      }
      await restartContainer(configuration.docker, access.container);
      await waitUntilHealthy(server, access, access.container, api);
    },

    async readListFile(serverId: string, path: string) {
      const file = await listFile(serverId, path);
      const content = await readOptionalFile(file.localPath);
      return {
        content: content ?? "",
        exists: content !== undefined,
        hash: hashContent(content ?? ""),
      };
    },

    writeListFile,

    async backups(serverId: string, path?: string) {
      const { access } = resolve(serverId);
      if (path === undefined) {
        return listBackups(backupDirectory(access), basename(access.file));
      }
      const file = await listFile(serverId, path);
      return listBackups(file.backupDirectory, file.backupName);
    },

    async readBackup(serverId: string, id: string, path?: string) {
      const { access } = resolve(serverId);
      if (path === undefined) {
        return maskedText(
          await readBackup(backupDirectory(access), basename(access.file), id),
        );
      }
      const file = await listFile(serverId, path);
      return readBackup(file.backupDirectory, file.backupName, id);
    },

    async restoreBackup(serverId: string, id: string, path?: string) {
      const { access } = resolve(serverId);
      if (path !== undefined) {
        const file = await listFile(serverId, path);
        return writeListFile(
          serverId,
          path,
          await readBackup(file.backupDirectory, file.backupName, id),
        );
      }
      const content = await readBackup(
        backupDirectory(access),
        basename(access.file),
        id,
      );
      ensureValid(documentValues(parseBlockyDocument(content)));
      return withFileLock(access.file, async () =>
        persistConfig(serverId, await readConfigText(access), content),
      );
    },
  };
}
