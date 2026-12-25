import { NextResponse, type NextRequest } from "next/server";
import { validateRequestOrigin } from "@/lib/security";

export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) {
    const check = validateRequestOrigin(req);
    if (!check.allowed) {
      const message =
        check.reason === "missing_origin"
          ? "Request blocked: missing Origin header"
          : "Request blocked: untrusted origin";
      return NextResponse.json({ error: message }, { status: 403 });
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
