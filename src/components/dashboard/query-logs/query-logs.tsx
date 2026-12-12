"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MobileQueryLog } from "~/components/dashboard/query-logs/mobile-query-log";
import type { QueryLogRow } from "~/components/dashboard/query-logs/query-log-identity";
import { identifyQueryLogRows } from "~/components/dashboard/query-logs/query-log-identity";
import {
  useDashboardServers,
  useSelectedServers,
} from "~/components/dashboard/server-context";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useLogDiagnostics } from "~/hooks/use-log-diagnostics";
import { usePrefetchAdjacentPages } from "~/hooks/use-prefetch-adjacent-pages";
import { useT } from "~/i18n/provider";
import {
  BLOCKY_DNS_RECORD_TYPES,
  BLOCKY_RESPONSE_TYPES,
  isDnsRecordType,
  isResponseType,
} from "~/lib/constants";
import { useTRPC } from "~/trpc/react";
import { createColumns } from "./columns";
import { DataTable } from "./data-table";
import type { QueryLogFilter } from "./query-log-filter-combobox";
import { QueryLogFilterCombobox } from "./query-log-filter-combobox";

export function QueryLogs({
  showServerColumn = false,
}: {
  showServerColumn?: boolean;
}) {
  const trpc = useTRPC();
  const t = useT();
  const tableColumns = useMemo(
    () =>
      showServerColumn
        ? [
            { accessorKey: "hostname", header: t.common.server },
            ...createColumns(t),
          ]
        : createColumns(t),
    [t, showServerColumn],
  );
  const dashboard = useDashboardServers();
  const serverIds = useSelectedServers("view");
  const scopeKey = serverIds.join(",");
  const [pageState, setPageState] = useState({ scopeKey, page: 0 });
  const pageIndex = pageState.scopeKey === scopeKey ? pageState.page : 0;
  const setPageIndex = useCallback(
    (page: number) => setPageState({ scopeKey, page }),
    [scopeKey],
  );
  const [filter, setFilter] = useState<QueryLogFilter>(null);
  const [responseTypeFilter, setResponseTypeFilter] = useState("ALL");
  const [questionTypeFilter, setQuestionTypeFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState(10);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const handleFilterChange = useCallback(
    (value: QueryLogFilter) => {
      setFilter(value);
      setPageIndex(0);
    },
    [setPageIndex],
  );

  const handleResponseTypeChange = useCallback(
    (value: string) => {
      setResponseTypeFilter(value);
      setPageIndex(0);
    },
    [setPageIndex],
  );

  const handleQuestionTypeChange = useCallback(
    (value: string) => {
      setQuestionTypeFilter(value);
      setPageIndex(0);
    },
    [setPageIndex],
  );

  const search = filter?.type === "domain-search" ? filter.value : undefined;
  const domain = filter?.type === "domain" ? filter.value : undefined;
  const client = filter?.type === "client" ? filter.value : undefined;
  const responseType = isResponseType(responseTypeFilter)
    ? responseTypeFilter
    : undefined;
  const questionType = isDnsRecordType(questionTypeFilter)
    ? questionTypeFilter
    : undefined;
  const searchParams = {
    search,
    domain,
    client,
    limit: pageSize,
    offset: pageIndex * pageSize,
    responseType,
    questionType,
  };

  const rows = useQuery(
    trpc.logs.rows.queryOptions(
      { ...searchParams, limit: pageSize + 1, serverIds },
      {
        refetchOnWindowFocus: autoRefresh,
        refetchInterval: autoRefresh ? 30_000 : false,
      },
    ),
  );
  const count = useQuery(
    trpc.logs.count.queryOptions(
      { search, domain, client, responseType, questionType, serverIds },
      {
        refetchOnWindowFocus: autoRefresh,
        refetchInterval: autoRefresh ? 30_000 : false,
      },
    ),
  );
  useLogDiagnostics("rows", rows.data?.diagnostics);
  useLogDiagnostics("count", count.data?.diagnostics);
  const queryLogsData = rows.data && {
    items: identifyQueryLogRows(rows.data.items.slice(0, pageSize)).map(
      (item) => ({
        ...item,
        hostname:
          dashboard.servers.find((server) => server.id === item.serverId)
            ?.name ?? t.common.unknown,
      }),
    ),
  };
  const totalCount =
    rows.data?.diagnostics.length || count.data?.diagnostics.length
      ? undefined
      : count.data?.totalCount;
  const { isFetching: isFetchingLogs, isLoading: isLoadingLogs, error } = rows;
  const refetch = useCallback(
    () => Promise.all([rows.refetch(), count.refetch()]),
    [count, rows],
  );

  const handleAutoRefreshChange = useCallback(
    (enabled: boolean) => {
      setAutoRefresh(enabled);
      if (enabled) {
        refetch();
      }
    },
    [refetch],
  );

  useEffect(() => {
    if (error) {
      toast.error(t.queryLogs.fetchFailed, {
        description: error.message,
        id: "query-logs-error",
      });
    } else {
      toast.dismiss("query-logs-error");
    }
  }, [error, t]);

  const pageCount =
    totalCount === undefined ? undefined : Math.ceil(totalCount / pageSize);
  const hasNextPage = rows.data
    ? rows.data.items.length > pageSize
    : pageCount !== undefined && pageIndex < pageCount - 1;
  const queryClient = useQueryClient();

  usePrefetchAdjacentPages({
    enabled: !isFetchingLogs && queryLogsData !== undefined,
    currentPage: pageIndex,
    totalPages: pageCount ?? 0,
    prefetchPage: (targetPage) => {
      queryClient.prefetchQuery(
        trpc.logs.rows.queryOptions({
          ...searchParams,
          serverIds,
          limit: pageSize + 1,
          offset: targetPage * pageSize,
        }),
      );
    },
  });

  const getRowId = useCallback((entry: QueryLogRow) => entry.rowId, []);
  const renderMobileRow = useCallback(
    (entry: QueryLogRow) => (
      <MobileQueryLog entry={entry} showServer={showServerColumn} />
    ),
    [showServerColumn],
  );
  const refreshLogs = useCallback(() => refetch(), [refetch]);
  const table = (
    <DataTable
      columns={tableColumns}
      // biome-ignore lint/suspicious/noUnnecessaryConditions: Biome resolves useQuery to its initialData overload. https://github.com/biomejs/biome/issues/12345
      data={queryLogsData?.items ?? []}
      pageCount={pageCount}
      hasNextPage={hasNextPage}
      pageIndex={pageIndex}
      onPageChange={setPageIndex}
      pageSize={pageSize}
      onPageSizeChange={setPageSize}
      isLoading={isLoadingLogs}
      getRowId={getRowId}
      renderMobileRow={renderMobileRow}
    />
  );

  return (
    <Card role="region" aria-label={t.queryLogs.title}>
      <CardHeader>
        <div className="flex w-full flex-row flex-wrap items-center justify-between gap-y-3">
          <div className="flex min-w-40 flex-1 flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              {t.queryLogs.title}
            </CardTitle>
            <CardDescription>{t.queryLogs.description}</CardDescription>
          </div>
          <div className="flex h-full items-center justify-center gap-4 pl-4">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="auto-refresh"
                className="text-sm text-muted-foreground"
              >
                {t.queryLogs.auto}
              </Label>
              <Tooltip disableHoverableContent>
                <TooltipTrigger asChild>
                  <span className="inline-flex">
                    <Switch
                      id="auto-refresh"
                      checked={autoRefresh}
                      onCheckedChange={handleAutoRefreshChange}
                    />
                  </span>
                </TooltipTrigger>
                <TooltipContent sideOffset={4}>
                  {t.queryLogs.autoTooltip}
                </TooltipContent>
              </Tooltip>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="responsive-icon"
                  onClick={refreshLogs}
                  disabled={isFetchingLogs}
                  aria-label={t.queryLogs.refresh}
                >
                  <RefreshCw className={isFetchingLogs ? "animate-spin" : ""} />
                </Button>
              </TooltipTrigger>
              <TooltipContent sideOffset={4}>
                {t.queryLogs.refresh}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <QueryLogFilterCombobox
            value={filter}
            onChange={handleFilterChange}
          />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Select
              value={responseTypeFilter}
              onValueChange={handleResponseTypeChange}
            >
              <SelectTrigger
                size="responsive"
                aria-label={t.queryLogs.byReason}
                className="w-full sm:w-36"
              >
                <SelectValue placeholder={t.queryLogs.response} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t.queryLogs.allReasons}</SelectItem>
                {BLOCKY_RESPONSE_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={questionTypeFilter}
              onValueChange={handleQuestionTypeChange}
            >
              <SelectTrigger
                size="responsive"
                aria-label={t.queryLogs.byType}
                className="w-full sm:w-auto sm:min-w-28"
              >
                <SelectValue placeholder={t.queryLogs.type} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t.queryLogs.allTypes}</SelectItem>
                {BLOCKY_DNS_RECORD_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>{table}</CardContent>
    </Card>
  );
}
