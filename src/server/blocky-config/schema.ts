import { z } from "zod";
import { goDurationPattern } from "~/lib/duration";

// Blocky also reads plain numbers as minutes.
const duration = z.union([
  z.number(),
  z
    .string()
    .regex(goDurationPattern, "Invalid duration, for example 30s or 1h"),
]);
const count = z.number().int();
const stringList = z.array(z.string()).nullish();
const listGroups = z.record(z.string(), z.array(z.string()).nullable());
const startStrategy = z.enum(["blocking", "failOnError", "fast"]);
const portList = z.union([
  z.number().int(),
  z.string(),
  z.array(z.union([z.number().int(), z.string()])),
]);

const section = <Shape extends z.core.$ZodLooseShape>(shape: Shape) =>
  z.looseObject(shape).nullish();

const loading = section({
  refreshPeriod: duration.optional(),
  downloads: section({
    timeout: duration.optional(),
    writeTimeout: duration.optional(),
    readTimeout: duration.optional(),
    readHeaderTimeout: duration.optional(),
    attempts: count.optional(),
    cooldown: duration.optional(),
  }),
  concurrency: count.optional(),
  strategy: startStrategy.optional(),
  maxErrorsPerSource: count.optional(),
});

const bootstrapEntry = z.union([
  z.string(),
  z.looseObject({ upstream: z.string(), ips: stringList }),
]);

const blockyConfigurationSchema = z.looseObject({
  upstreams: section({
    init: section({ strategy: startStrategy.optional() }),
    groups: listGroups.nullish(),
    strategy: z.enum(["parallel_best", "strict", "random"]).optional(),
    timeout: duration.optional(),
    userAgent: z.string().optional(),
  }),
  connectIPVersion: z.enum(["dual", "v4", "v6"]).optional(),
  customDNS: section({
    customTTL: duration.optional(),
    filterUnmappedTypes: z.boolean().optional(),
    rewrite: z.record(z.string(), z.string()).nullish(),
    mapping: z.record(z.string(), z.unknown()).nullish(),
    zone: z.string().optional(),
  }),
  conditional: section({
    fallbackUpstream: z.boolean().optional(),
    rewrite: z.record(z.string(), z.string()).nullish(),
    mapping: z.record(z.string(), z.string()).nullish(),
  }),
  blocking: section({
    denylists: listGroups.nullish(),
    allowlists: listGroups.nullish(),
    clientGroupsBlock: listGroups.nullish(),
    blockType: z.string().optional(),
    blockTTL: duration.optional(),
    loading,
  }),
  caching: section({
    minTime: duration.optional(),
    maxTime: duration.optional(),
    maxItemsCount: count.optional(),
    prefetching: z.boolean().optional(),
    prefetchExpires: duration.optional(),
    prefetchThreshold: count.optional(),
    prefetchMaxItemsCount: count.optional(),
    cacheTimeNegative: duration.optional(),
  }),
  clientLookup: section({
    upstream: z.string().optional(),
    singleNameOrder: z.array(count).nullish(),
    clients: listGroups.nullish(),
  }),
  prometheus: section({
    enable: z.boolean().optional(),
    path: z.string().optional(),
  }),
  queryLog: section({
    type: z
      .enum([
        "",
        "console",
        "none",
        "mysql",
        "postgresql",
        "timescale",
        "csv",
        "csv-client",
      ])
      .optional(),
    target: z.string().optional(),
    logRetentionDays: count.optional(),
    creationAttempts: count.optional(),
    creationCooldown: duration.optional(),
    fields: stringList,
    flushInterval: duration.optional(),
  }),
  redis: section({
    address: z.string().optional(),
    username: z.string().optional(),
    password: z.string().optional(),
    database: count.optional(),
    required: z.boolean().optional(),
    connectionAttempts: count.optional(),
    connectionCooldown: duration.optional(),
    sentinelUsername: z.string().optional(),
    sentinelPassword: z.string().optional(),
    sentinelAddresses: stringList,
  }),
  minTlsServeVersion: z.union([z.string(), z.number()]).optional(),
  certFile: z.string().optional(),
  keyFile: z.string().optional(),
  bootstrapDns: z.union([bootstrapEntry, z.array(bootstrapEntry)]).nullish(),
  filtering: section({ queryTypes: stringList }),
  fqdnOnly: section({ enable: z.boolean().optional() }),
  hostsFile: section({
    sources: stringList,
    hostsTTL: duration.optional(),
    filterLoopback: z.boolean().optional(),
    loading,
  }),
  ports: section({
    dns: portList.optional(),
    tls: portList.optional(),
    https: portList.optional(),
    http: portList.optional(),
    dohPath: z.string().optional(),
  }),
  log: section({
    level: z.enum(["trace", "debug", "info", "warn", "error"]).optional(),
    format: z.enum(["text", "json"]).optional(),
    timestamp: z.boolean().optional(),
    privacy: z.boolean().optional(),
  }),
  ede: section({ enable: z.boolean().optional() }),
  specialUseDomains: section({
    "rfc6762-appendixG": z.boolean().optional(),
    enable: z.boolean().optional(),
  }),
  ecs: section({
    useAsClient: z.boolean().optional(),
    forward: z.boolean().optional(),
    ipv4Mask: count.optional(),
    ipv6Mask: count.optional(),
  }),
});

export type BlockyConfiguration = z.infer<typeof blockyConfigurationSchema>;

/** Returns the typed configuration, or readable problems if it is unusable. */
export function checkBlockyConfiguration(values: unknown) {
  const result = blockyConfigurationSchema.safeParse(values);
  if (result.success) {
    return { config: result.data, problems: [] };
  }
  return {
    config: null,
    problems: result.error.issues.map(
      (issue) => `${issue.path.join(".") || "root"}: ${issue.message}`,
    ),
  };
}
