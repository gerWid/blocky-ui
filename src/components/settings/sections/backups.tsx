"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, History } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { SectionCard } from "~/components/settings/editors";
import {
  notifyConfigError,
  notifySaved,
  useSettings,
} from "~/components/settings/use-blocky-config";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Skeleton } from "~/components/ui/skeleton";
import { useLocale, useT } from "~/i18n/provider";
import { useTRPC } from "~/trpc/react";

interface Backup {
  id: string;
  createdAt: Date;
  size: number;
}

type Action = { kind: "view" | "restore"; backup: Backup } | null;

function BackupRow({
  backup,
  onAction,
}: {
  backup: Backup;
  onAction: (action: Action) => void;
}) {
  const t = useT().settings.backups;
  const { locale } = useLocale();
  const view = useCallback(
    () => onAction({ kind: "view", backup }),
    [backup, onAction],
  );
  const restore = useCallback(
    () => onAction({ kind: "restore", backup }),
    [backup, onAction],
  );
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <span className="text-sm tabular-nums">
        {backup.createdAt.toLocaleString(locale)}
        <span className="ml-2 text-xs text-muted-foreground">
          {(backup.size / 1024).toLocaleString(locale, {
            maximumFractionDigits: 1,
          })}{" "}
          KB
        </span>
      </span>
      <span className="flex gap-1">
        <Button variant="ghost" size="sm" onClick={view}>
          <Eye />
          {t.view}
        </Button>
        <Button variant="outline" size="sm" onClick={restore}>
          <History />
          {t.restore}
        </Button>
      </span>
    </li>
  );
}

function BackupContent({ path, id }: { path?: string; id: string }) {
  const trpc = useTRPC();
  const { serverId } = useSettings();
  const content = useQuery(
    trpc.blockyConfig.readBackup.queryOptions({ serverId, id, path }),
  );
  if (content.data === undefined) {
    return <Skeleton className="h-64 w-full" />;
  }
  return (
    <pre className="max-h-[60vh] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs">
      {content.data}
    </pre>
  );
}

function BackupList({ path, title }: { path?: string; title: string }) {
  const t = useT();
  const b = t.settings.backups;
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { serverId, canRestart } = useSettings();
  const backups = useQuery(
    trpc.blockyConfig.backups.queryOptions({ serverId, path }),
  );
  const restore = useMutation(
    trpc.blockyConfig.restoreBackup.mutationOptions({
      onSettled: () =>
        queryClient.invalidateQueries(trpc.blockyConfig.pathFilter()),
    }),
  );
  const { mutateAsync } = restore;
  const [action, setAction] = useState<Action>(null);
  const close = useCallback((open: boolean) => {
    if (!open) {
      setAction(null);
    }
  }, []);
  const confirm = useCallback(async () => {
    if (!action) {
      return;
    }
    setAction(null);
    try {
      const result = await mutateAsync({
        serverId,
        path,
        id: action.backup.id,
      });
      if ("refreshed" in result) {
        toast.success(b.restoredFile);
      } else {
        notifySaved(result, t);
      }
    } catch (error) {
      notifyConfigError(error, t);
    }
  }, [action, b, mutateAsync, path, serverId, t]);

  const dialogTitle = action?.kind === "restore" ? b.confirmTitle : title;
  let description = "";
  if (action) {
    const date = action.backup.createdAt.toLocaleString();
    description =
      action.kind === "restore"
        ? b.confirmDescription(date, path === undefined && canRestart)
        : date;
  }

  return (
    <SectionCard title={title}>
      {backups.data ? (
        <BackupItems backups={backups.data} onAction={setAction} />
      ) : (
        <Skeleton className="h-20 w-full" />
      )}
      <Dialog open={action !== null} onOpenChange={close}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {action?.kind === "view" ? (
            <BackupContent path={path} id={action.backup.id} />
          ) : null}
          {action?.kind === "restore" ? (
            <DialogFooter>
              <Button variant="destructive" onClick={confirm}>
                <History />
                {b.restore}
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

function BackupItems({
  backups,
  onAction,
}: {
  backups: Backup[];
  onAction: (action: Action) => void;
}) {
  const t = useT().settings.backups;
  if (!backups.length) {
    return <p className="text-sm text-muted-foreground">{t.none}</p>;
  }
  return (
    <ul className="divide-y rounded-md border">
      {backups.map((backup) => (
        <BackupRow key={backup.id} backup={backup} onAction={onAction} />
      ))}
    </ul>
  );
}

export function BackupsSection() {
  const t = useT().settings.backups;
  const { files, saving } = useSettings();
  return (
    <div className="space-y-6" aria-busy={saving}>
      <p className="text-sm text-muted-foreground">{t.description}</p>
      <BackupList title={t.config} />
      {files
        .filter((file) => file.editable)
        .map((file) => (
          <BackupList key={file.path} path={file.path} title={file.path} />
        ))}
    </div>
  );
}
