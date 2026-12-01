// Server-side auth helpers (Node runtime only).
import { timingSafeEqual, createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { integrations, isConfigured } from "../config";
import { SESSION_COOKIE, authPolicy, verifySession, type SessionPayload } from "./session";

export function authProvider(): "supabase" | "local" | "none" {
  if (isConfigured("supabase") && process.env.AUTH_PROVIDER !== "local") return "supabase";
  if (process.env.AUTH_ADMIN_EMAIL && process.env.AUTH_ADMIN_PASSWORD) return "local";
  return "none";
}

const sameSecret = (a: string, b: string) => {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
};

function emailAllowed(email: string) {
  const list = (process.env.AUTH_ALLOWED_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length === 0 || list.includes(email.toLowerCase());
}

/** Returns the authenticated email, or null. Never reveals which part was wrong. */
export async function authenticate(email: string, password: string): Promise<{ email: string; provider: "supabase" | "local" } | null> {
  const provider = authProvider();
  if (provider === "local") {
    const okEmail = sameSecret(email.toLowerCase(), process.env.AUTH_ADMIN_EMAIL!.toLowerCase());
    const okPass = sameSecret(password, process.env.AUTH_ADMIN_PASSWORD!);
    return okEmail && okPass ? { email: email.toLowerCase(), provider } : null;
  }
  if (provider === "supabase") {
    const s = integrations.supabase();
    const client = createClient(s.url!, process.env.SUPABASE_ANON_KEY ?? s.serviceRoleKey!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.user?.email || !emailAllowed(data.user.email)) return null;
    return { email: data.user.email.toLowerCase(), provider };
  }
  return null;
}

/** The current user from the session cookie (route handlers / server components). */
export async function currentUser(): Promise<SessionPayload | null> {
  if (authPolicy() !== "required") return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token, process.env.AUTH_SECRET!);
}

/** Actor name for the audit log. */
export async function currentActor(): Promise<string> {
  const policy = authPolicy();
  if (policy === "disabled") return "demo-user (auth disabled)";
  return (await currentUser())?.sub ?? "anonymous";
}
