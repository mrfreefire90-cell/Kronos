// Signed session tokens (HMAC-SHA256 via Web Crypto) — works in both the Edge middleware
// and Node route handlers. Format: base64url(JSON payload) + "." + base64url(signature).

export const SESSION_COOKIE = "aif_session";
export const SESSION_TTL_S = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  sub: string; // user email
  role: "admin";
  provider: "supabase" | "local";
  exp: number; // unix seconds
}

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(p: Omit<SessionPayload, "exp">, secret: string, ttlS = SESSION_TTL_S): Promise<string> {
  const payload: SessionPayload = { ...p, exp: Math.floor(Date.now() / 1000) + ttlS };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}

export async function verifySession(token: string | undefined | null, secret: string): Promise<SessionPayload | null> {
  if (!token || !secret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
    if (typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
    return p;
  } catch {
    return null;
  }
}

/**
 * Auth policy (shared by middleware and routes):
 * - AUTH_SECRET set            -> login required.
 * - live mode, no AUTH_SECRET  -> app refuses to serve (misconfiguration).
 * - demo mode, no AUTH_SECRET  -> auth disabled (clearly shown in the UI).
 */
export function authPolicy(env: Record<string, string | undefined> = process.env): "required" | "disabled" | "misconfigured" {
  const secret = env.AUTH_SECRET?.trim();
  if (secret && secret.length >= 32) return "required";
  return env.APP_MODE === "live" ? "misconfigured" : "disabled";
}
