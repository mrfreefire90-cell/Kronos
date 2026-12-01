import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authPolicy, verifySession } from "@/lib/auth/session";

// Routes reachable without a session. Machine endpoints verify INTERNAL_API_TOKEN themselves.
const PUBLIC = [/^\/login$/, /^\/api\/auth\/(login|logout|me)$/, /^\/api\/health$/];
const MACHINE = [/^\/api\/webhooks\/n8n$/, /^\/api\/grok\/research$/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const policy = authPolicy();
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();
  if (MACHINE.some((r) => r.test(pathname)) && req.headers.get("authorization")?.startsWith("Bearer ")) return NextResponse.next();

  if (policy === "disabled") return NextResponse.next();
  if (policy === "misconfigured") {
    return NextResponse.json(
      { error: "auth_misconfigured", message: "Live mode requires AUTH_SECRET (>= 32 chars) and a login provider. See .env.example." },
      { status: 503 },
    );
  }
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, process.env.AUTH_SECRET!);
  if (session) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
