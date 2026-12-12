import type { Messages } from "~/i18n/messages/en";
import { en } from "~/i18n/messages/en";
import type { LogEntry } from "~/server/logs/types";

const reasonSuffixPattern = /\s*\(.*\)\s*$/u;
const reasonContextPattern = /\((?<context>.*)\)\s*$/u;

export function getQueryReason(
  { reason, responseType }: Pick<LogEntry, "reason" | "responseType">,
  t: Messages = en,
) {
  const label =
    reason?.replace(reasonSuffixPattern, "").trim() ||
    responseType ||
    t.common.unknown;
  const context = (reason ?? "")
    .match(reasonContextPattern)
    ?.groups?.context?.trim();
  let detail = context ?? null;

  if (responseType === "REBIND") {
    detail = t.queryLogs.rebinding;
  } else if (context && responseType === "BLOCKED") {
    detail = t.queryLogs.group(context);
  } else if (context && responseType === "RESOLVED") {
    detail = t.queryLogs.resolvedBy(context);
  }

  return { label, detail };
}

export function formatQueryDuration(
  { durationMs, responseType }: Pick<LogEntry, "durationMs" | "responseType">,
  t: Messages = en,
) {
  if (durationMs === null) {
    return t.common.unknown;
  }

  if (
    durationMs === 0 &&
    [
      "CACHED",
      "HOSTSFILE",
      "CUSTOMDNS",
      "BLOCKED",
      "SPECIAL",
      "FILTERED",
      "NOTFQDN",
    ].includes(responseType ?? "")
  ) {
    return t.queryLogs.local;
  }

  return `${durationMs} ms`;
}
