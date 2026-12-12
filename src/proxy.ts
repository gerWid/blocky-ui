import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isValidSession, SESSION_COOKIE } from "~/server/auth/session";
import { getConfiguration } from "~/server/config";

export async function proxy(request: NextRequest) {
  const { auth } = await getConfiguration();
  if (!auth) {
    return NextResponse.next();
  }
  const { pathname, search } = request.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }
  if (
    isValidSession(request.cookies.get(SESSION_COOKIE)?.value, auth.password)
  ) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  if (pathname !== "/") {
    login.searchParams.set("next", `${pathname}${search}`);
  }
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon|favicon.ico).*)"],
};
