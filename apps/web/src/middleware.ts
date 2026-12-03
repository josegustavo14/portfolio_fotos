import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  extractBearerToken,
  verifyAdminSessionToken,
  verifyCameraSyncTokenSignature,
} from "@/lib/auth";

function isCameraSyncBearerRoute(pathname: string): boolean {
  return (
    pathname === "/api/admin/uploads" ||
    pathname === "/api/admin/uploads/check" ||
    pathname === "/api/admin/camera-sync/install" ||
    pathname === "/api/admin/camera-sync/status"
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname === "/admin/login" ||
    pathname.startsWith("/api/admin/auth")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  let valid = await verifyAdminSessionToken(token);

  if (!valid && isCameraSyncBearerRoute(pathname)) {
    const bearer = extractBearerToken(request);
    if (bearer) {
      valid = await verifyCameraSyncTokenSignature(bearer);
    }
  }

  if (!valid) {
    if (pathname.startsWith("/api/admin")) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
