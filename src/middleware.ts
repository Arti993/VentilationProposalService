import { NextRequest, NextResponse } from "next/server";
import { detectLocale, isLocale, LOCALE_COOKIE, localizedPath } from "./shared/i18n/config";

export function middleware(request: NextRequest) {
  const first = request.nextUrl.pathname.split("/")[1];
  if (!isLocale(first)) {
    const locale = detectLocale(request.headers.get("x-vercel-ip-country"), request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language") ?? "");
    const target = request.nextUrl.clone(); target.pathname = localizedPath(target.pathname, locale);
    const response = NextResponse.redirect(target, 307);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const headers = new Headers(request.headers);
  headers.set("x-next-intl-locale", first);
  const response = NextResponse.next({ request: { headers } });
  response.cookies.set(LOCALE_COOKIE, first, { path: "/", maxAge: 31536000, sameSite: "lax", secure: request.nextUrl.protocol === "https:" });
  response.headers.set("Content-Language", first);
  return response;
}
// APIs (including authentication), assets, and durable Workflow deliveries keep their original URLs.
export const config = { matcher: ["/((?!api(?:/|$)|_next(?:/|$)|_vercel(?:/|$)|\\.well-known(?:/|$)|.*\\..*).*)"] };
