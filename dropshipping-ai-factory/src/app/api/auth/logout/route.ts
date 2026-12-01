import { audit } from "@/lib/audit";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  await audit("auth.logout", null).catch(() => undefined);
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
