// Go duration such as 30s, 1h30m or 500ms, as Blocky reads them.
export const goDurationPattern =
  /^[-+]?(?:0|(?:(?:\d+(?:\.\d*)?|\.\d+)(?:ns|us|µs|μs|ms|s|m|h))+)$/u;

function isDuration(value: string) {
  return goDurationPattern.test(value.trim());
}

const minutesPattern = /^\d+$/u;

/** Accepts Go durations and plain minutes, the two forms Blocky reads. */
export function isDurationInput(value: string) {
  const trimmed = value.trim();
  return minutesPattern.test(trimmed) || isDuration(trimmed);
}

/** Converts a form value back to what the configuration stores. */
export function durationValue(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return;
  }
  return minutesPattern.test(trimmed) ? Number(trimmed) : trimmed;
}

export function durationText(value: string | number | null | undefined) {
  return value === null || value === undefined ? "" : String(value);
}
