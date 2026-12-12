import { env } from "~/env";
import type { Configuration } from "~/server/config/schema";
import { isTimeZone, UTC } from "~/server/logs/timestamp";

/**
 * Time zone of MySQL timestamps, which carry no offset. Blocky writes them in
 * its own local time when its connection uses loc=Local. Uses the source's
 * timezone setting, then the TZ environment variable, then UTC.
 */
export function sourceTimeZone(source: Configuration["logSources"][string]) {
  if (source.type !== "mysql") {
    return UTC;
  }
  if (source.timezone) {
    return source.timezone;
  }
  return env.TZ && isTimeZone(env.TZ) ? env.TZ : UTC;
}
