import { z } from "zod";
import { audit } from "@/lib/audit";
import { authenticate } from "@/lib/auth/server";
import { SESSION_COOKIE, SESSION_TTL_S, authPolicy, signSession } from "@/lib/auth/session";
import { handleError, json } from "@/lib/http";

export const dynamic = "force-dynamic";

// Basic in-process brute-force throttle: 5 failures per IP per 15 minutes.
const failures = new Map<string, number[]>();

export async function POST(req: Request) {
  try {
    if (authPolicy() !== "required") return json({ error: "auth_not_enabled", message: "Authentication is not enabled (set AUTH_SECRET)." }, 400);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const recent = (failures.get(ip) ?? []).filter((t) => Date.now() - t < 15 * 60_000);
    if (recent.length >= 5) return json({ error: "too_many_attempts", message: "Too many failed attempts. Try again later." }, 429);

    const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1).max(200) }).parse(await req.json());
    const user = await authenticate(email, password);
    if (!user) {
      failures.set(ip, [...recent, Date.now()]);
      await audit("auth.login_failed", email, {}, "anonymous");
      return json({ error: "invalid_credentials", message: "Invalid email or password." }, 401);
    }
    failures.delete(ip);
    const token = await signSession({ sub: user.email, role: "admin", provider: user.provider }, process.env.AUTH_SECRET!);
    await audit("auth.login", user.email, { provider: user.provider }, user.email);
    const res = json({ ok: true, email: user.email });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
      path: "/",
      maxAge: SESSION_TTL_S,
    });
    return res;
  } catch (e) {
    return handleError(e);
  }
}
