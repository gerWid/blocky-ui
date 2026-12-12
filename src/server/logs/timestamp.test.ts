import { expect, it } from "vitest";
import {
  isTimeZone,
  normalizeLogTimestamp,
  zonedDateParts,
} from "~/server/logs/timestamp";

it.each([
  ["2026-09-05 12:30:00.100", "2026-09-05T12:30:00.100Z"],
  ["2026-09-05 12:30:00.1+00", "2026-09-05T12:30:00.100Z"],
  ["2026-09-05T14:30:00.1+02:00", "2026-09-05T12:30:00.100Z"],
  ["2026-09-05T12:30:00Z", "2026-09-05T12:30:00.000Z"],
  [null, null],
  ["invalid", null],
])(
  "normalizes timestamps independently of the dashboard host timezone",
  (input, expected) => {
    expect(normalizeLogTimestamp(input)).toBe(expected);
  },
);

it("preserves local wall-clock interpretation for timezone-less CSV dates", () => {
  const value = "2026-09-05 12:30:00.100";

  expect(normalizeLogTimestamp(value, "local")).toBe(
    new Date(value).toISOString(),
  );
  expect(normalizeLogTimestamp("2026-09-05T14:30:00+02:00", "local")).toBe(
    "2026-09-05T12:30:00.000Z",
  );
});

it.each([
  // Winter time, UTC+1
  ["2026-12-12 17:23:05.123", "2026-12-12T16:23:05.123Z"],
  // Summer time, UTC+2
  ["2026-07-01 12:00:00", "2026-07-01T10:00:00.000Z"],
  // Offsets in the value win over the configured zone
  ["2026-12-12T17:23:05Z", "2026-12-12T17:23:05.000Z"],
  ["2026-12-12 17:23:05+00", "2026-12-12T17:23:05.000Z"],
])(
  "reads timestamps without offset in a configured time zone (%s)",
  (input, expected) => {
    expect(normalizeLogTimestamp(input, "Europe/Berlin")).toBe(expected);
  },
);

it("formats instants as wall-clock parts of a time zone", () => {
  const instant = new Date("2026-12-12T16:23:05.123Z");
  expect(zonedDateParts(instant, "Europe/Berlin")).toEqual({
    year: 2026,
    month: "12",
    day: "12",
    hours: "17",
    minutes: "23",
    seconds: "05",
    milliseconds: "123",
  });
  expect(zonedDateParts(instant, "UTC").hours).toBe("16");
});

it("recognizes time zone names", () => {
  expect(isTimeZone("Europe/Berlin")).toBe(true);
  expect(isTimeZone("Mars/Olympus")).toBe(false);
});
