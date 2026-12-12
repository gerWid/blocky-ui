import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  isValidSession,
  loginAttempts,
  passwordMatches,
  readCookie,
} from "~/server/auth/session";

describe("sessions", () => {
  const now = 1_700_000_000_000;

  it("accepts its own tokens until they expire", () => {
    const { token } = createSessionToken("correct horse", 1, now);
    expect(isValidSession(token, "correct horse", now + 1000)).toBe(true);
    expect(isValidSession(token, "correct horse", now + 86_400_001)).toBe(
      false,
    );
  });

  it("rejects changed tokens and tokens for another password", () => {
    const { token } = createSessionToken("correct horse", 1, now);
    const [expires, signature] = token.split(".");
    expect(isValidSession(token, "other password", now)).toBe(false);
    expect(
      isValidSession(
        `${Number(expires) + 1}.${signature}`,
        "correct horse",
        now,
      ),
    ).toBe(false);
    expect(isValidSession(undefined, "correct horse", now)).toBe(false);
    expect(isValidSession("garbage", "correct horse", now)).toBe(false);
  });

  it("compares passwords exactly", () => {
    expect(passwordMatches("secret-1", "secret-1")).toBe(true);
    expect(passwordMatches("secret-1 ", "secret-1")).toBe(false);
  });

  it("reads cookies from a header", () => {
    expect(
      readCookie("a=1; blocky-ui-session=x.y; b=2", "blocky-ui-session"),
    ).toBe("x.y");
    expect(readCookie(null, "blocky-ui-session")).toBeUndefined();
  });

  it("blocks a client after repeated failures", () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(loginAttempts.blocked("10.0.0.9", now)).toBe(false);
      loginAttempts.fail("10.0.0.9", now);
    }
    expect(loginAttempts.blocked("10.0.0.9", now)).toBe(true);
    expect(loginAttempts.blocked("10.0.0.9", now + 16 * 60_000)).toBe(false);
  });
});
