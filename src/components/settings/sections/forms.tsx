"use client";

import type { FieldSpec } from "~/components/settings/form-section";
import { FormSection } from "~/components/settings/form-section";
import { useSettings } from "~/components/settings/use-blocky-config";
import type { Messages } from "~/i18n/messages/en";
import { useT } from "~/i18n/provider";

type Forms = Messages["settings"]["forms"];

const databaseLogTypes = new Set(["mysql", "postgresql", "timescale"]);

function options(values: readonly string[]) {
  return values.map((value) => ({ value, label: value }));
}

/** List loading options shared by blocking and hosts files. */
function loadingFields(
  prefix: "blocking" | "hostsFile",
  f: Forms["loading"],
  t: Messages["settings"],
): FieldSpec[] {
  return [
    {
      path: [prefix, "loading", "refreshPeriod"],
      type: "duration",
      label: f.refreshPeriod,
      description: f.refreshPeriodDescription,
    },
    {
      path: [prefix, "loading", "strategy"],
      type: "select",
      label: f.strategy,
      description: f.strategyDescription,
      options: [
        { value: "blocking", label: t.startStrategies.blocking },
        { value: "failOnError", label: t.startStrategies.failOnError },
        { value: "fast", label: t.startStrategies.fast },
      ],
    },
    {
      path: [prefix, "loading", "concurrency"],
      type: "number",
      label: f.concurrency,
    },
    {
      path: [prefix, "loading", "maxErrorsPerSource"],
      type: "number",
      label: f.maxErrors,
      description: f.maxErrorsDescription,
    },
    {
      path: [prefix, "loading", "downloads", "timeout"],
      type: "duration",
      label: f.downloadTimeout,
    },
    {
      path: [prefix, "loading", "downloads", "attempts"],
      type: "number",
      label: f.attempts,
    },
    {
      path: [prefix, "loading", "downloads", "cooldown"],
      type: "duration",
      label: f.cooldown,
    },
  ];
}

export function BlockingOptionsSection() {
  const t = useT().settings;
  const f = t.forms;
  return (
    <FormSection
      groups={[
        {
          title: f.blocking.title,
          fields: [
            {
              path: ["blocking", "blockType"],
              type: "text",
              label: f.blocking.blockType,
              description: f.blocking.blockTypeDescription,
              placeholder: "zeroIp",
            },
            {
              path: ["blocking", "blockTTL"],
              type: "duration",
              label: f.blocking.blockTTL,
              description: f.blocking.blockTTLDescription,
            },
          ],
        },
        {
          title: f.loading.title,
          description: f.loading.description,
          fields: [
            ...loadingFields("blocking", f.loading, t),
            {
              path: ["blocking", "loading", "downloads", "readTimeout"],
              type: "duration",
              label: f.loading.readTimeout,
            },
            {
              path: ["blocking", "loading", "downloads", "writeTimeout"],
              type: "duration",
              label: f.loading.writeTimeout,
            },
            {
              path: ["blocking", "loading", "downloads", "readHeaderTimeout"],
              type: "duration",
              label: f.loading.readHeaderTimeout,
            },
          ],
        },
      ]}
    />
  );
}

export function CachingSection() {
  const f = useT().settings.forms.caching;
  return (
    <FormSection
      groups={[
        {
          title: f.title,
          description: f.description,
          fields: [
            {
              path: ["caching", "minTime"],
              type: "duration",
              label: f.minTime,
              description: f.minTimeDescription,
            },
            {
              path: ["caching", "maxTime"],
              type: "duration",
              label: f.maxTime,
              description: f.maxTimeDescription,
            },
            {
              path: ["caching", "cacheTimeNegative"],
              type: "duration",
              label: f.negative,
              description: f.negativeDescription,
            },
            {
              path: ["caching", "maxItemsCount"],
              type: "number",
              label: f.maxItems,
              description: f.unlimited,
            },
          ],
        },
        {
          title: f.prefetchTitle,
          description: f.prefetchDescription,
          fields: [
            {
              path: ["caching", "prefetching"],
              type: "boolean",
              defaultValue: false,
              label: f.prefetching,
            },
            {
              path: ["caching", "prefetchExpires"],
              type: "duration",
              label: f.prefetchExpires,
            },
            {
              path: ["caching", "prefetchThreshold"],
              type: "number",
              label: f.prefetchThreshold,
            },
            {
              path: ["caching", "prefetchMaxItemsCount"],
              type: "number",
              label: f.prefetchMaxItems,
              description: f.unlimited,
            },
          ],
        },
      ]}
    />
  );
}

export function FilteringSection() {
  const t = useT().settings;
  const f = t.forms.filtering;
  return (
    <FormSection
      groups={[
        {
          title: f.title,
          fields: [
            {
              path: ["filtering", "queryTypes"],
              type: "list",
              label: f.queryTypes,
              description: f.queryTypesDescription,
              placeholder: "AAAA",
            },
            {
              path: ["fqdnOnly", "enable"],
              type: "boolean",
              defaultValue: false,
              label: f.fqdnOnly,
              description: f.fqdnOnlyDescription,
            },
            {
              path: ["specialUseDomains", "enable"],
              type: "boolean",
              defaultValue: true,
              label: f.specialUse,
              description: f.specialUseDescription,
            },
            {
              path: ["specialUseDomains", "rfc6762-appendixG"],
              type: "boolean",
              defaultValue: true,
              label: f.appendixG,
              description: f.appendixGDescription,
            },
            {
              path: ["ede", "enable"],
              type: "boolean",
              defaultValue: false,
              label: f.ede,
              description: f.edeDescription,
            },
          ],
        },
        {
          title: f.hostsTitle,
          description: f.hostsDescription,
          fields: [
            {
              path: ["hostsFile", "sources"],
              type: "list",
              label: f.hostsSources,
              description: f.listHint,
              placeholder: "/etc/hosts",
            },
            {
              path: ["hostsFile", "hostsTTL"],
              type: "duration",
              label: f.hostsTTL,
            },
            {
              path: ["hostsFile", "filterLoopback"],
              type: "boolean",
              defaultValue: false,
              label: f.filterLoopback,
            },
            ...loadingFields("hostsFile", t.forms.loading, t),
          ],
        },
      ]}
    />
  );
}

export function QueryLogSection() {
  const f = useT().settings.forms.queryLog;
  const { config } = useSettings();
  const type = config.queryLog?.type ?? "";
  return (
    <FormSection
      groups={[
        {
          title: f.title,
          description: f.description,
          fields: [
            {
              path: ["queryLog", "type"],
              type: "select",
              label: f.type,
              options: options([
                "console",
                "none",
                "mysql",
                "postgresql",
                "timescale",
                "csv",
                "csv-client",
              ]),
            },
            {
              path: ["queryLog", "target"],
              type: databaseLogTypes.has(type) ? "secret" : "text",
              label: f.target,
              description: f.targetDescription,
            },
            {
              path: ["queryLog", "logRetentionDays"],
              type: "number",
              label: f.retention,
              description: f.retentionDescription,
            },
            {
              path: ["queryLog", "fields"],
              type: "list",
              label: f.fields,
              description: f.fieldsDescription,
              placeholder: f.allFields,
            },
            {
              path: ["queryLog", "flushInterval"],
              type: "duration",
              label: f.flushInterval,
            },
            {
              path: ["queryLog", "creationAttempts"],
              type: "number",
              label: f.creationAttempts,
            },
            {
              path: ["queryLog", "creationCooldown"],
              type: "duration",
              label: f.creationCooldown,
            },
          ],
        },
      ]}
    />
  );
}

export function NetworkSection() {
  const f = useT().settings.forms.network;
  return (
    <FormSection
      groups={[
        {
          title: f.portsTitle,
          description: f.portsDescription,
          fields: [
            { path: ["ports", "dns"], type: "ports", label: f.dns },
            { path: ["ports", "tls"], type: "ports", label: f.tls },
            { path: ["ports", "https"], type: "ports", label: f.https },
            { path: ["ports", "http"], type: "ports", label: f.http },
            {
              path: ["ports", "dohPath"],
              type: "text",
              label: f.dohPath,
              placeholder: "/dns-query",
            },
          ],
        },
        {
          title: f.connectionsTitle,
          fields: [
            {
              path: ["connectIPVersion"],
              type: "select",
              label: f.ipVersion,
              description: f.ipVersionDescription,
              options: options(["dual", "v4", "v6"]),
            },
            {
              path: ["minTlsServeVersion"],
              type: "select",
              label: f.minTls,
              options: options(["1.0", "1.1", "1.2", "1.3"]),
            },
            { path: ["certFile"], type: "text", label: f.certFile },
            { path: ["keyFile"], type: "text", label: f.keyFile },
          ],
        },
        {
          title: f.ecsTitle,
          description: f.ecsDescription,
          fields: [
            {
              path: ["ecs", "useAsClient"],
              type: "boolean",
              defaultValue: false,
              label: f.ecsUseAsClient,
            },
            {
              path: ["ecs", "forward"],
              type: "boolean",
              defaultValue: false,
              label: f.ecsForward,
            },
            { path: ["ecs", "ipv4Mask"], type: "number", label: f.ipv4Mask },
            { path: ["ecs", "ipv6Mask"], type: "number", label: f.ipv6Mask },
          ],
        },
      ]}
    />
  );
}

export function SystemSection() {
  const f = useT().settings.forms.system;
  return (
    <FormSection
      groups={[
        {
          title: f.logTitle,
          fields: [
            {
              path: ["log", "level"],
              type: "select",
              label: f.level,
              options: options(["trace", "debug", "info", "warn", "error"]),
            },
            {
              path: ["log", "format"],
              type: "select",
              label: f.format,
              options: options(["text", "json"]),
            },
            {
              path: ["log", "timestamp"],
              type: "boolean",
              defaultValue: true,
              label: f.timestamp,
            },
            {
              path: ["log", "privacy"],
              type: "boolean",
              defaultValue: false,
              label: f.privacy,
              description: f.privacyDescription,
            },
          ],
        },
        {
          title: f.prometheusTitle,
          fields: [
            {
              path: ["prometheus", "enable"],
              type: "boolean",
              defaultValue: false,
              label: f.prometheusEnable,
            },
            {
              path: ["prometheus", "path"],
              type: "text",
              label: f.prometheusPath,
              placeholder: "/metrics",
            },
          ],
        },
        {
          title: f.redisTitle,
          description: f.redisDescription,
          fields: [
            { path: ["redis", "address"], type: "text", label: f.address },
            { path: ["redis", "username"], type: "text", label: f.username },
            { path: ["redis", "password"], type: "secret", label: f.password },
            { path: ["redis", "database"], type: "number", label: f.database },
            {
              path: ["redis", "required"],
              type: "boolean",
              defaultValue: false,
              label: f.required,
            },
            {
              path: ["redis", "connectionAttempts"],
              type: "number",
              label: f.attempts,
            },
            {
              path: ["redis", "connectionCooldown"],
              type: "duration",
              label: f.cooldown,
            },
            {
              path: ["redis", "sentinelAddresses"],
              type: "list",
              label: f.sentinelAddresses,
              description: f.sentinelDescription,
            },
            {
              path: ["redis", "sentinelUsername"],
              type: "text",
              label: f.sentinelUsername,
            },
            {
              path: ["redis", "sentinelPassword"],
              type: "secret",
              label: f.sentinelPassword,
            },
          ],
        },
      ]}
    />
  );
}
