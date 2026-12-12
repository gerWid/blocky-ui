"use client";

import { Activity, ChartPie, ChevronDown, Database, List } from "lucide-react";
import { useDashboardServers } from "~/components/dashboard/server-context";
import { Button } from "~/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import type { Messages } from "~/i18n/messages/en";
import { useT } from "~/i18n/provider";
import { aggregateStatistics } from "~/lib/aggregate-statistics";
import { formatCount } from "~/lib/utils";
import { StatCard } from "./stat-card";

function cardDetails(
  overview: ReturnType<typeof aggregateStatistics>,
  inventory: { denylistGroups: number; allowlistDomains: number } | undefined,
  s: Messages["statistics"],
) {
  return {
    response: s.avgResponse(overview ? overview.avgResponseMs : 0),
    outcomes: s.droppedErrors(
      formatCount(overview ? overview.dropped : 0),
      formatCount(overview ? overview.errors : 0),
    ),
    cache: s.cachedEntries(formatCount(overview ? overview.cacheEntries : 0)),
    listed: s.listedDetail(
      inventory?.denylistGroups ?? 0,
      formatCount(inventory?.allowlistDomains ?? 0),
    ),
  };
}

export function StatisticsOverview() {
  const t = useT();
  const s = t.statistics;
  const dashboard = useDashboardServers();
  const overview = aggregateStatistics(dashboard.statistics ?? []);
  const isLoading = dashboard.statisticsLoading;
  const inventories =
    dashboard.statistics?.flatMap((result) =>
      result.success
        ? [
            {
              id: result.serverId,
              name:
                dashboard.servers.find(
                  (server) => server.id === result.serverId,
                )?.name ?? result.serverId,
              ...result.data.overview,
            },
          ]
        : [],
    ) ?? [];
  const [inventory] = inventories;
  const domainCounts = inventories.map((server) => server.listedDomains);
  const minimum = domainCounts.length ? Math.min(...domainCounts) : 0;
  const maximum = domainCounts.length ? Math.max(...domainCounts) : 0;
  const domainRange =
    minimum === maximum
      ? formatCount(minimum)
      : s.range(formatCount(minimum), formatCount(maximum));

  if (!(isLoading || overview)) {
    return null;
  }
  const details = cardDetails(overview, inventory, s);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        title={s.totalQueries}
        value={overview ? overview.totalQueries : 0}
        icon={Activity}
        isLoading={isLoading}
        tooltip={s.last24h}
        detail={details.response}
      />
      <StatCard
        title={s.queryOutcomes}
        value={overview ? overview.blocked : 0}
        valueLabel={s.blockedLabel}
        icon={ChartPie}
        badge={
          overview
            ? {
                value: `${overview.blockedPercentage.toFixed(1)}%`,
                variant: "destructive",
              }
            : undefined
        }
        isLoading={isLoading}
        tooltip={s.outcomesTooltip}
        detail={details.outcomes}
      />
      <StatCard
        title={s.cacheHitRate}
        value={overview ? `${overview.cacheHitRate.toFixed(1)}%` : "0%"}
        icon={Database}
        isLoading={isLoading}
        tooltip={s.cacheTooltip}
        detail={details.cache}
      />
      {dashboard.selection.selected("view").length > 1 ? (
        <StatCard title={s.listedDomains} icon={List} isLoading={isLoading}>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                aria-label={s.byServerButton}
                className="-mx-2 -my-1 h-17 w-[calc(100%+1rem)] flex-col items-start gap-2 px-2 py-1 text-left hover:bg-accent"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="text-xl font-bold tabular-nums">
                    {domainRange}
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  {minimum === maximum ? s.perServer : s.rangePerServer}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              collisionPadding={16}
              className="w-132 max-w-[calc(100vw-2rem)] bg-popover p-0 dark:bg-popover"
              aria-label={s.byServer}
            >
              <div className="max-h-[min(32rem,60vh,var(--radix-popover-content-available-height))] [scrollbar-gutter:stable] overflow-y-auto overscroll-contain rounded-md [color-scheme:dark] [&>[data-slot=table-container]]:overflow-visible">
                <Table className="table-fixed text-xs sm:text-sm">
                  <TableHeader className="sticky top-0 z-10 bg-popover">
                    <TableRow className="hover:bg-transparent [&>th]:h-auto [&>th]:py-3 [&>th]:leading-5">
                      <TableHead className="w-[30%] pl-4">
                        {t.common.server}
                      </TableHead>
                      <TableHead className="w-[22%] text-right">
                        {s.domainsColumn}
                      </TableHead>
                      <TableHead className="w-[24%] text-right">
                        {s.allowlistedColumn}
                      </TableHead>
                      <TableHead className="w-[24%] pr-4 text-right whitespace-normal">
                        {s.denyGroupsColumn}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inventories.map((server) => (
                      <TableRow key={server.id}>
                        <TableCell className="py-3 pl-4 font-medium break-words whitespace-normal">
                          {server.name}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {server.listedDomains.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground tabular-nums">
                          {server.allowlistDomains.toLocaleString()}
                        </TableCell>
                        <TableCell className="pr-4 text-right text-muted-foreground tabular-nums">
                          {server.denylistGroups}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </PopoverContent>
          </Popover>
        </StatCard>
      ) : (
        <StatCard
          title={s.listedDomains}
          value={inventory?.listedDomains ?? 0}
          icon={List}
          isLoading={isLoading}
          tooltip={s.listedTooltip}
          detail={details.listed}
        />
      )}
    </div>
  );
}
