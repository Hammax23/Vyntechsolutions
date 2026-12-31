import { NextRequest, NextResponse } from "next/server";
import { adminCookieName, verifyAdminSession } from "@/lib/admin-session";
import { canAccessAdminApi } from "@/lib/admin-acl";
import {
  verifyVynRankSession,
  vynrankCookieName,
} from "@/lib/vynrank/session";
import { portalCookieName, verifyPortalSession } from "@/lib/portal/session";
import {
  canAccessVynRankPath,
  defaultPathForRole,
} from "@/lib/vynrank/acl";
import {
  fetchActiveUrlRedirects,
  findMatchingRedirect,
  resolveRedirectDestination,
  shouldSkipRedirectLookup,
} from "@/lib/cms/redirects";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!shouldSkipRedirectLookup(pathname)) {
    try {
      const redirects = await fetchActiveUrlRedirects();
      const match = findMatchingRedirect(pathname, redirects);
      if (match) {
        const destination = resolveRedirectDestination(match.toUrl, request.nextUrl);
        const status = match.redirectType === "temporary" ? 302 : 301;
        return NextResponse.redirect(destination, status);
      }
    } catch {
      /* Strapi offline — continue without redirect */
    }
  }

  // Workflow APIs self-enforce via requireStaff() in route handlers.
  if (pathname.startsWith("/api/workflow")) {
    return NextResponse.next();
  }

  // /api/admin/auth is public (login/verify/me/logout self-enforce)
  const adminPath = pathname.replace(/\/+$/, "") || pathname;
  if (adminPath === "/api/admin/auth" || adminPath.startsWith("/api/admin/auth/")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/admin")) {
    const token = request.cookies.get(adminCookieName())?.value;
    const session = await verifyAdminSession(token);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessAdminApi(session.role, request.method, pathname)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  // /api/vynrank/auth is public
  const vynApi = pathname.replace(/\/+$/, "") || pathname;
  if (vynApi === "/api/vynrank/auth" || vynApi.startsWith("/api/vynrank/auth/")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/vynrank")) {
    const token = request.cookies.get(vynrankCookieName())?.value;
    const session = await verifyVynRankSession(token);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const portalApi = pathname.replace(/\/+$/, "") || pathname;
  if (portalApi === "/api/portal/auth" || portalApi.startsWith("/api/portal/auth/")) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/portal")) {
    const token = request.cookies.get(portalCookieName())?.value;
    const session = await verifyPortalSession(token);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (pathname.startsWith("/portal")) {
    const isPublic =
      pathname === "/portal/login" ||
      pathname.startsWith("/portal/login/") ||
      pathname === "/portal/invite" ||
      pathname.startsWith("/portal/invite/") ||
      pathname === "/portal/reset" ||
      pathname.startsWith("/portal/reset/");
    const token = request.cookies.get(portalCookieName())?.value;
    const session = await verifyPortalSession(token);
    if (isPublic) {
      const expired = request.nextUrl.searchParams.get("expired") === "1";
      if (session && !expired && pathname.startsWith("/portal/login")) {
        return NextResponse.redirect(new URL("/portal", request.url));
      }
      return NextResponse.next();
    }
    if (!session) {
      const login = new URL("/portal/login", request.url);
      login.searchParams.set("next", pathname);
      return NextResponse.redirect(login);
    }
  }

  // Protect /vynrank pages (except login)
  if (pathname.startsWith("/vynrank")) {
    const isLogin = pathname === "/vynrank/login" || pathname.startsWith("/vynrank/login/");
    const token = request.cookies.get(vynrankCookieName())?.value;
    const session = await verifyVynRankSession(token);

    if (isLogin) {
      if (session?.role === "client") {
        return NextResponse.redirect(new URL("/portal/login", request.url));
      }
      if (session) {
        const dest = defaultPathForRole(session.role);
        return NextResponse.redirect(new URL(dest, request.url));
      }
      return NextResponse.next();
    }

    if (!session) {
      const login = new URL("/vynrank/login", request.url);
      login.searchParams.set("next", pathname);
      return NextResponse.redirect(login);
    }

    if (session.role === "client") {
      return NextResponse.redirect(new URL("/portal/login", request.url));
    }

    if (!canAccessVynRankPath(session.role, pathname)) {
      return NextResponse.redirect(new URL(defaultPathForRole(session.role), request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|woff2?)$).*)",
  ],
};
