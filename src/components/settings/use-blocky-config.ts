"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { createContext, use, useCallback, useState } from "react";
import { toast } from "sonner";
import type { Messages } from "~/i18n/messages/en";
import { useT } from "~/i18n/provider";
import type { BlockyConfiguration } from "~/server/blocky-config/schema";
import type { RouterOutputs } from "~/trpc/react";
import { useTRPC } from "~/trpc/react";

type ConfigErrorCode = keyof Messages["settings"]["errors"];

function errorCode(error: unknown): ConfigErrorCode {
  if (error instanceof TRPCClientError) {
    const code: unknown = error.data?.blockyConfigCode;
    if (typeof code === "string") {
      switch (code) {
        case "invalid-yaml":
        case "invalid-config":
        case "conflict":
        case "not-found":
        case "forbidden":
        case "restart-failed":
        case "rolled-back":
        case "docker":
          return code;
        default:
          return "unknown";
      }
    }
  }
  return "unknown";
}

/** Shows a translated title with the server's details for a failed action. */
export function notifyConfigError(error: unknown, t: Messages) {
  toast.error(t.settings.errors[errorCode(error)], {
    description: error instanceof Error ? error.message : undefined,
    duration: 15_000,
  });
}

export function notifySaved(
  result: Pick<
    RouterOutputs["blockyConfig"]["saveValues"],
    "changed" | "restarted" | "restartError"
  >,
  t: Messages,
) {
  const s = t.settings.saved;
  if (!result.changed) {
    toast.info(s.unchanged);
  } else if (result.restarted) {
    toast.success(s.restarted);
  } else if (result.restartError) {
    toast.warning(s.restartFailed, {
      description: result.restartError,
      duration: 15_000,
    });
  } else {
    toast.success(s.manualRestart, { duration: 10_000, richColors: true });
  }
}

export function useBlockyConfig(serverId: string) {
  const trpc = useTRPC();
  const t = useT();
  const queryClient = useQueryClient();
  const query = useQuery(
    trpc.blockyConfig.read.queryOptions(
      { serverId },
      { refetchOnWindowFocus: false, retry: false },
    ),
  );
  const mutation = useMutation(trpc.blockyConfig.saveValues.mutationOptions());

  async function save(config: Record<string, unknown>) {
    if (!query.data) {
      return false;
    }
    try {
      notifySaved(
        await mutation.mutateAsync({
          serverId,
          hash: query.data.hash,
          values: config,
        }),
        t,
      );
      return true;
    } catch (error) {
      notifyConfigError(error, t);
      return false;
    } finally {
      await queryClient.invalidateQueries(trpc.blockyConfig.pathFilter());
    }
  }

  return { query, save, saving: mutation.isPending };
}

export interface SettingsContextValue {
  serverId: string;
  config: BlockyConfiguration;
  hash: string;
  text: string;
  files: RouterOutputs["blockyConfig"]["read"]["files"];
  canRestart: boolean;
  saving: boolean;
  /** Saves the given top-level sections on top of the loaded configuration. */
  save: (sections: Record<string, unknown>) => Promise<boolean>;
  setDirty: (dirty: boolean) => void;
  openFile: (path: string) => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings() {
  const context = use(SettingsContext);
  if (!context) {
    throw new Error("Settings sections require a settings context.");
  }
  return context;
}

/** Local draft of a settings section that reports unsaved changes. */
export function useDraft<T>(initial: () => T) {
  const { setDirty } = useSettings();
  const [start] = useState(initial);
  const [draft, setDraft] = useState(start);
  const [dirty, setLocalDirty] = useState(false);
  const update = useCallback(
    (next: T) => {
      setDraft(next);
      setLocalDirty(true);
      setDirty(true);
    },
    [setDirty],
  );
  const reset = useCallback(() => {
    setDraft(start);
    setLocalDirty(false);
    setDirty(false);
  }, [start, setDirty]);
  return { draft, initial: start, update, dirty, reset };
}

/** Drops keys without a value so they disappear from the YAML file. */
export function compact<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  );
}
