import { type NextRequest, NextResponse } from "next/server";

const USER_TOKEN_COOKIE_KEY = "user_center_token";
const ADMIN_TOKEN_COOKIE_KEY = "admin_center_token";
const USER_LOGIN_ROUTE = "/login";
const USER_HOME_ROUTE = "/dashboard/recommend";
const ADMIN_HOME_ROUTE = "/admin";
const PUBLIC_USER_ROUTES = new Set([USER_LOGIN_ROUTE]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isDemoPage =
    process.env.SEA_ENABLE_DEMO === "1" &&
    request.nextUrl.searchParams.get("demo") === "1" &&
    (/^\/(?:community|knowledge|learn|search|interests|editor|companion)(?:\/|$)/.test(pathname) ||
      pathname === "/" ||
      /^\/article\/demo-/.test(pathname));
  if (isDemoPage) return NextResponse.next();
  const userToken = request.cookies.get(USER_TOKEN_COOKIE_KEY)?.value;
  const adminToken = request.cookies.get(ADMIN_TOKEN_COOKIE_KEY)?.value;

  const isPublicKnowledge =
    pathname === "/knowledge" ||
    (/^\/knowledge\/[^/]+(?:\/(?:read|sources))?$/.test(pathname) &&
      pathname !== "/knowledge/workbench");
  if (isPublicKnowledge) return NextResponse.next();

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isAdminLoginRoute = pathname === "/admin/login";
  const isAdminRegisterRoute = pathname === "/admin/register";

  if (isAdminRoute) {
    if (isAdminLoginRoute || isAdminRegisterRoute) {
      if (adminToken) {
        return NextResponse.redirect(new URL(ADMIN_HOME_ROUTE, request.url));
      }
      return NextResponse.next();
    }

    if (adminToken) {
      return NextResponse.next();
    }

    const adminLoginUrl = new URL(USER_LOGIN_ROUTE, request.url);
    adminLoginUrl.searchParams.set("role", "admin");
    adminLoginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(adminLoginUrl);
  }

  if (PUBLIC_USER_ROUTES.has(pathname)) {
    if (pathname !== USER_LOGIN_ROUTE) {
      return NextResponse.next();
    }
    if (userToken) {
      return NextResponse.redirect(new URL(USER_HOME_ROUTE, request.url));
    }
    return NextResponse.next();
  }

  if (userToken || adminToken) {
    return NextResponse.next();
  }

  const loginUrl = new URL(USER_LOGIN_ROUTE, request.url);
  loginUrl.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // v1/knowledge 承载桌面 WhaleHall 的 Bearer API（src/app/v1/knowledge），
  // 不走网页会话登录墙。
  matcher: ["/((?!api|v1/knowledge|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
