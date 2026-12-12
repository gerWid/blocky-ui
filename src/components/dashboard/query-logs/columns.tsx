"use client";

import type { ColumnDef, CoreFeatures } from "@tanstack/react-table";
import { formatQueryDuration } from "~/components/dashboard/query-logs/query-log-format";
import type { QueryLogRow } from "~/components/dashboard/query-logs/query-log-identity";
import { QueryReasonBadge } from "~/components/dashboard/query-logs/query-reason-badge";
import { OverflowTooltip } from "~/components/overflow-tooltip";
import type { Messages } from "~/i18n/messages/en";
import { useT } from "~/i18n/provider";

interface DomainCellProps {
  domain: string;
}

function DomainCell({ domain }: DomainCellProps) {
  return (
    <div className="flex h-full items-center">
      <OverflowTooltip
        text={domain}
        className="max-w-50 cursor-text select-text"
      />
    </div>
  );
}

function DurationCell({ entry }: { entry: QueryLogRow }) {
  return formatQueryDuration(entry, useT());
}

export function createColumns(
  t: Messages,
): ColumnDef<CoreFeatures, QueryLogRow>[] {
  return [
    {
      accessorKey: "requestTs",
      header: t.queryLogs.time,
      cell: ({ row }) => {
        const timestamp = row.original.requestTs;
        if (!timestamp) {
          return null;
        }
        const date = new Date(timestamp);
        return date.toLocaleString(undefined, {
          year: "2-digit",
          month: "numeric",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        });
      },
    },
    {
      accessorKey: "clientName",
      header: t.queryLogs.clientName,
    },
    {
      accessorKey: "questionName",
      header: t.common.domain,
      cell: ({ row }) => {
        const domain = row.original.questionName;
        if (!domain) {
          return null;
        }
        return <DomainCell domain={domain} />;
      },
    },
    {
      accessorKey: "questionType",
      header: t.queryLogs.type,
    },
    {
      accessorKey: "reason",
      header: t.queryLogs.reason,
      cell: ({ row }) => <QueryReasonBadge entry={row.original} showTooltip />,
    },
    {
      accessorKey: "durationMs",
      header: t.queryLogs.duration,
      cell: ({ row }) => <DurationCell entry={row.original} />,
    },
  ];
}
