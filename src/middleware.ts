import { NextResponse, type NextRequest } from "next/server";

const LOCALES = ["en", "tr"] as const;
const SESSION_COOKIE = "gh_session";

function preferredLocale(request: NextRequest): string {
  const cookieLocale = request.cookies.get("gh_locale")?.value;
  if (cookieLocale && (LOCALES as readonly string[]).includes(cookieLocale)) return cookieLocale;
  const header = request.headers.get("accept-language") ?? "";
  if (/(^|,)\s*tr\b/i.test(header)) return "tr";
  return "en";
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const segments = pathname.split("/");
  const maybeLocale = segments[1];

  if (!maybeLocale || !(LOCALES as readonly string[]).includes(maybeLocale)) {
    const locale = preferredLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  // Coarse gate. Real authorization happens server-side in every page and action.
  const protectedPrefixes = ["/dashboard", "/notifications", "/account"];
  const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(`/${maybeLocale}${prefix}`));
  if (isProtected && !request.cookies.get(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${maybeLocale}/login`;
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|images|favicon.ico|robots.txt|sitemap.xml).*)"],
};
