import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  loginAttempts,
  passwordMatches,
  SESSION_COOKIE,
} from "~/server/auth/session";
import { getConfiguration } from "~/server/config";

const bodySchema = z.object({ password: z.string().max(1024) });

function clientAddress(request: NextRequest) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  const { auth } = await getConfiguration();
  if (!auth) {
    return NextResponse.json({ ok: true });
  }
  const client = clientAddress(request);
  if (loginAttempts.blocked(client)) {
    return NextResponse.json({ error: "too-many-attempts" }, { status: 429 });
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!(body.success && passwordMatches(body.data.password, auth.password))) {
    loginAttempts.fail(client);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return NextResponse.json({ error: "invalid-password" }, { status: 401 });
  }
  loginAttempts.reset(client);
  const { token, expires } = createSessionToken(
    auth.password,
    auth.sessionDays,
  );
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      request.nextUrl.protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https",
    path: "/",
    expires,
  });
  return response;
}
