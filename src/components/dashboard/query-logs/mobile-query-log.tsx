"use client";

import { ChevronRight, Clock3, Server } from "lucide-react";
import { useCallback, useState } from "react";
import {
  formatQueryDuration,
  getQueryReason,
} from "~/components/dashboard/query-logs/query-log-format";
import { QueryReasonBadge } from "~/components/dashboard/query-logs/query-reason-badge";
import { useT } from "~/i18n/provider";
import type { LogEntry } from "~/server/logs/types";

export function MobileQueryLog({
  entry,
  showServer,
}: {
  entry: LogEntry;
  showServer: boolean;
}) {
  const t = useT();
  const q = t.queryLogs;
  const [hasTruncatedName, setHasTruncatedName] = useState(false);
  const observeSummary = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(() => {
      setHasTruncatedName(
        [...element.querySelectorAll("[data-query-name]")].some(
          (name) => name.scrollWidth > name.clientWidth,
        ),
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { detail } = getQueryReason(entry, t);
  const timestamp = entry.requestTs ? new Date(entry.requestTs) : null;
  const client = entry.clientName || entry.clientIp || q.unknownClient;

  return (
    <details className="group open:bg-muted/25">
      <summary
        ref={observeSummary}
        className="grid cursor-pointer list-none grid-cols-[6rem_minmax(0,1fr)_0.875rem] grid-rows-[auto_auto] items-center gap-x-3 gap-y-1 px-3 py-3.5 outline-offset-[-2px] hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring motion-safe:transition-colors [&::-webkit-details-marker]:hidden"
      >
        <span className="row-span-2 grid h-full grid-rows-subgrid items-center justify-items-center border-r border-border/60 pr-3">
          <QueryReasonBadge entry={entry} />
          <time
            dateTime={entry.requestTs ?? undefined}
            className="text-xs text-muted-foreground tabular-nums"
          >
            {timestamp?.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }) ?? t.common.unknown}
          </time>
        </span>
        <span data-query-name className="min-w-0 truncate text-sm">
          {entry.questionName || q.unknownDomain}
        </span>
        <ChevronRight
          aria-hidden
          className="row-span-2 size-3.5 text-muted-foreground group-open:rotate-90 motion-safe:transition-transform"
        />
        <span
          data-query-name
          className="col-start-2 min-w-0 truncate text-xs text-muted-foreground"
        >
          {client}
        </span>
      </summary>
      <div className="space-y-4 border-t border-border/60 px-6 py-4">
        {hasTruncatedName ? (
          <dl className="space-y-3">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t.common.domain}
              </dt>
              <dd className="mt-1 text-sm break-all">
                {entry.questionName || q.unknownDomain}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t.common.client}
              </dt>
              <dd className="mt-1 text-sm break-words">{client}</dd>
            </div>
          </dl>
        ) : null}
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs text-muted-foreground">{q.recordType}</dt>
            <dd className="mt-1 text-sm break-words">
              {entry.questionType || t.common.unknown}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{q.duration}</dt>
            <dd className="mt-1 text-sm">{formatQueryDuration(entry, t)}</dd>
          </div>
        </dl>
        {detail ? (
          <div>
            <p className="text-xs text-muted-foreground">{q.reason}</p>
            <p className="mt-1 text-sm leading-relaxed break-words">{detail}</p>
          </div>
        ) : null}
        <div className="space-y-2 text-xs text-muted-foreground">
          {entry.clientIp && entry.clientIp !== client ? (
            <p className="break-all">
              {q.clientIp}{" "}
              <span className="ml-1 text-foreground">{entry.clientIp}</span>
            </p>
          ) : null}
          {showServer ? (
            <div className="flex items-start gap-2">
              <Server aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 break-words">
                {t.common.server}{" "}
                <span className="ml-1 text-foreground">
                  {entry.hostname || t.common.unknown}
                </span>
              </span>
            </div>
          ) : null}
          <div className="flex items-start gap-2">
            <Clock3 aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <time dateTime={entry.requestTs ?? undefined}>
              {timestamp?.toLocaleString() ?? q.unknownTime}
            </time>
          </div>
        </div>
      </div>
    </details>
  );
}
