import {
  createHash,
  createHmac,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export const SESSION_COOKIE = "blocky-ui-session";

const DAY_MS = 86_400_000;
const keys = new Map<string, Buffer>();

// A slow key derivation keeps leaked cookies from revealing weak passwords quickly.
function signingKey(password: string) {
  let key = keys.get(password);
  if (!key) {
    key = scryptSync(password, "blocky-ui-session", 32);
    keys.set(password, key);
  }
  return key;
}

function sign(password: string, payload: string) {
  return createHmac("sha256", signingKey(password))
    .update(payload)
    .digest("base64url");
}

function safeEqual(a: string, b: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function passwordMatches(input: string, password: string) {
  return safeEqual(input, password);
}

export function createSessionToken(
  password: string,
  days: number,
  now = Date.now(),
) {
  const expires = now + days * DAY_MS;
  return {
    token: `${expires}.${sign(password, String(expires))}`,
    expires: new Date(expires),
  };
}

export function isValidSession(
  token: string | undefined,
  password: string,
  now = Date.now(),
) {
  if (!token) {
    return false;
  }
  const [expires, signature, ...rest] = token.split(".");
  if (!(expires && signature) || rest.length) {
    return false;
  }
  const expiresAt = Number(expires);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) {
    return false;
  }
  return safeEqual(signature, sign(password, expires));
}

export function readCookie(header: string | null, name: string) {
  for (const part of header?.split(";") ?? []) {
    const separator = part.indexOf("=");
    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }
}

const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60_000;
const failures = new Map<string, { count: number; since: number }>();

/** Limits password guesses per client address. */
export const loginAttempts = {
  blocked(client: string, now = Date.now()) {
    const entry = failures.get(client);
    if (!entry || now - entry.since > FAILURE_WINDOW_MS) {
      failures.delete(client);
      return false;
    }
    return entry.count >= MAX_FAILURES;
  },
  fail(client: string, now = Date.now()) {
    const entry = failures.get(client);
    if (!entry || now - entry.since > FAILURE_WINDOW_MS) {
      failures.set(client, { count: 1, since: now });
      return;
    }
    entry.count += 1;
  },
  reset(client: string) {
    failures.delete(client);
  },
};
