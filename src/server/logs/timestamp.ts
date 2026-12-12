const timezoneHourPattern = /[+-]\d{2}$/u;
const timezonePattern = /(?:Z|[+-]\d{2}:?\d{2})$/iu;

export const UTC = "UTC";

/**
 * How a timestamp without offset is read: "utc", "local" for the dashboard
 * host, or an IANA time zone such as Europe/Berlin.
 */
export type TimestampZone = "utc" | "local" | (string & {});

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, format);
  }
  return format;
}

export function isTimeZone(value: string) {
  try {
    formatter(value);
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock parts of an instant in a time zone. */
export function zonedDateParts(date: Date, timeZone: string) {
  const pad = (value: number, length = 2) =>
    String(value).padStart(length, "0");
  if (timeZone === UTC) {
    return {
      year: date.getUTCFullYear(),
      month: pad(date.getUTCMonth() + 1),
      day: pad(date.getUTCDate()),
      hours: pad(date.getUTCHours()),
      minutes: pad(date.getUTCMinutes()),
      seconds: pad(date.getUTCSeconds()),
      milliseconds: pad(date.getUTCMilliseconds(), 3),
    };
  }
  const parts = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: parts.month ?? "01",
    day: parts.day ?? "01",
    hours: parts.hour ?? "00",
    minutes: parts.minute ?? "00",
    seconds: parts.second ?? "00",
    milliseconds: pad(date.getUTCMilliseconds(), 3),
  };
}

function zoneOffset(time: number, timeZone: string) {
  const whole = Math.floor(time / 1000) * 1000;
  const parts = zonedDateParts(new Date(whole), timeZone);
  const asUtc = Date.UTC(
    parts.year,
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hours),
    Number(parts.minutes),
    Number(parts.seconds),
  );
  return asUtc - whole;
}

/** Converts a wall-clock time in a time zone to the instant it describes. */
function fromWallClock(utcGuess: number, timeZone: string) {
  const first = utcGuess - zoneOffset(utcGuess, timeZone);
  const second = utcGuess - zoneOffset(first, timeZone);
  return second;
}

export function normalizeLogTimestamp(
  value: string | null,
  timezone: TimestampZone = "utc",
): string | null {
  if (!value) {
    return null;
  }
  let normalized = value.replace(" ", "T");
  const hasOffset =
    timezonePattern.test(normalized) || timezoneHourPattern.test(normalized);
  if (timezoneHourPattern.test(normalized)) {
    normalized += ":00";
  } else if (timezone !== "local" && !hasOffset) {
    normalized += "Z";
  }
  let time = Date.parse(normalized);
  if (
    Number.isFinite(time) &&
    !hasOffset &&
    timezone !== "local" &&
    timezone !== "utc" &&
    timezone !== UTC
  ) {
    time = fromWallClock(time, timezone);
  }
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
