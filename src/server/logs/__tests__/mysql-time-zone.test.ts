import type { StartedMySqlContainer } from "@testcontainers/mysql";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { makeEntry, setupMysql } from "~/server/logs/__tests__/setup";
import type { MySQLLogProvider } from "~/server/logs/mysql/provider";

// Blocky with loc=Local stores Berlin wall-clock times without an offset.
// The test helper writes the UTC parts of these values verbatim.
const wallClock = ["15:10", "17:10", "17:40"].map((time) =>
  makeEntry({ requestTs: `2026-12-12T${time}:00Z` }),
);

let provider: MySQLLogProvider;
let container: StartedMySqlContainer;

beforeAll(async () => {
  ({ provider, container } = await setupMysql(
    wallClock,
    "test",
    "Europe/Berlin",
  ));
}, 120_000);

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  await provider.close();
  await container.stop();
});

it("filters stored wall-clock times in the configured time zone", async () => {
  // 17:20 in Berlin: only the 17:40 entry is newer.
  await expect(
    provider.getQueryLogCountSince({}, new Date("2026-12-12T16:20:00Z")),
  ).resolves.toBe(1);
});

it("places stored wall-clock times in the matching chart buckets", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-12T17:00:00Z"));

  const buckets = await provider.getQueriesOverTime({ range: "24h" });
  const total = (time: string) =>
    buckets.find((bucket) => bucket.time === time)?.total;

  expect(total("2026-12-12T14:00:00.000Z")).toBe(1);
  expect(total("2026-12-12T16:00:00.000Z")).toBe(2);
  expect(total("2026-12-12T17:00:00.000Z")).toBe(0);
});
