"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Database, Pause, Power } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect } from "react";
import { ActionLayout } from "~/components/dashboard/action-layout";
import { useDashboardServers } from "~/components/dashboard/server-context";
import { StatusBadge } from "~/components/dashboard/status-badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { useCountdown } from "~/hooks/use-countdown";
import { useServerCommand } from "~/hooks/use-server-command";
import type { Messages } from "~/i18n/messages/en";
import { useT } from "~/i18n/provider";
import { useTRPC } from "~/trpc/react";

const DURATION_PRESETS = [
  { minutes: 5, value: "5m", icon: Pause },
  { minutes: 15, value: "15m", icon: Pause },
  { minutes: 30, value: "30m", icon: Pause },
  { minutes: 0, value: "0", icon: Power },
];

function blockingStatus(
  mixed: boolean,
  unavailable: number,
  enabled: number,
  t: Messages["blocking"],
) {
  if (mixed) {
    return { tone: "warning", label: t.mixed } as const;
  }
  if (unavailable > 0) {
    return { tone: "warning", label: t.unknown } as const;
  }
  if (enabled > 0) {
    return { tone: "success", label: t.enabled } as const;
  }
  return { tone: "danger", label: t.disabled } as const;
}
export function ServerStatus({ controls }: { controls?: ReactNode }) {
  const trpc = useTRPC();
  const t = useT().blocking;
  const dashboard = useDashboardServers();
  const command = useServerCommand("blocking");
  const queryClient = useQueryClient();
  const targets = dashboard.selection.selected("blocking");
  const known =
    dashboard.statuses?.flatMap((result) =>
      targets.includes(result.serverId) && result.success ? [result.data] : [],
    ) ?? [];
  const enabled = known.filter((status) => status.enabled).length;
  const disabled = known.length - enabled;
  const unavailable = targets.length - known.length;
  const mixed = enabled > 0 && disabled > 0;
  const countdown = useCountdown(
    targets.length === 1 ? known[0]?.autoEnableInSec : undefined,
    dashboard.statusUpdatedAt,
  );
  useEffect(() => {
    if (countdown === 0) {
      queryClient.invalidateQueries(trpc.servers.blockingStatus.pathFilter());
    }
  }, [trpc, countdown, queryClient]);

  const displayStatus = blockingStatus(mixed, unavailable, enabled, t);
  const showDisable = enabled > 0 || unavailable > 0;

  const enableBlocking = useCallback(
    () => command.execute({ action: "enable" }),
    [command],
  );
  return (
    <Card role="region" aria-label={t.title} className="min-h-52">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            {t.title}
          </span>
          {dashboard.loading ? (
            <Skeleton className="h-5 w-16" />
          ) : (
            <StatusBadge tone={displayStatus.tone}>
              {displayStatus.label}
            </StatusBadge>
          )}
        </CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ActionLayout controls={controls}>
          {dashboard.loading ? (
            <div
              className="grid grid-cols-2 gap-2"
              role="status"
              aria-label={t.loading}
            >
              {DURATION_PRESETS.map((preset) => (
                <Skeleton key={preset.value} className="h-9 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {disabled > 0 && countdown !== null && countdown > 0 ? (
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t.autoEnablesIn(
                    Math.floor(countdown / 60),
                    (countdown % 60).toString().padStart(2, "0"),
                  )}
                </p>
              ) : null}
              {disabled > 0 || unavailable > 0 ? (
                <Button
                  size="responsive"
                  className="flex w-full items-center gap-2"
                  disabled={command.isPending}
                  onClick={enableBlocking}
                >
                  {!showDisable && <Power className="size-4" />}
                  {targets.length > 1 ? t.enableSelected : t.enable}
                </Button>
              ) : null}
              {showDisable ? (
                <div className="grid grid-cols-2 gap-2">
                  {DURATION_PRESETS.map((preset) => (
                    <DisableButton
                      key={preset.value}
                      preset={preset}
                      execute={command.execute}
                      isPending={command.isPending}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </ActionLayout>
      </CardContent>
    </Card>
  );
}

function DisableButton({
  preset,
  execute,
  isPending,
}: {
  preset: (typeof DURATION_PRESETS)[number];
  execute: ReturnType<typeof useServerCommand>["execute"];
  isPending: boolean;
}) {
  const disable = useCallback(
    () => execute({ action: "disable", duration: preset.value }),
    [execute, preset.value],
  );
  const t = useT().blocking;
  const Icon = preset.icon;
  return (
    <Button
      size="responsive"
      variant={preset.value === "0" ? "destructive" : "outline"}
      disabled={isPending}
      className="flex items-center gap-2"
      onClick={disable}
    >
      <Icon className="size-4" />
      {preset.minutes ? t.minutes(preset.minutes) : t.disable}
    </Button>
  );
}
