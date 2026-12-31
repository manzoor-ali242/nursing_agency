import { NextResponse, type NextRequest } from "next/server";
import { hostedAuth, usesSitesAuth } from "#hcs-auth";

export function proxy(request: NextRequest) {
  if (hostedAuth) return hostedAuth.middleware(request);
  if (!usesSitesAuth && request.nextUrl.pathname.startsWith("/auth/")) {
    return new NextResponse("Portal sign-in is being configured.", { status:503 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/auth/:path*", "/portal/:path*", "/api/agency/:path*", "/api/care/:path*", "/api/nurse-documents/:path*"],
};
