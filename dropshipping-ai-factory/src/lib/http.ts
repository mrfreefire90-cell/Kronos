import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getMode, internalToken } from "./config";
import { GuardrailError } from "./guardrails";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

export function handleError(e: unknown) {
  if (e instanceof ZodError) return json({ error: "validation_error", issues: e.issues }, 400);
  if (e instanceof GuardrailError) return json({ error: e.code, message: e.message }, 423);
  const msg = (e as Error)?.message ?? "Unknown error";
  if (/not found/i.test(msg)) return json({ error: "not_found", message: msg }, 404);
  if (/not awaiting approval/i.test(msg)) return json({ error: "conflict", message: msg }, 409);
  console.error(e);
  return json({ error: "internal_error", message: msg }, 500);
}

/**
 * Machine-to-machine auth for n8n / the Grok Bot service. In demo mode without a token the
 * endpoints are open (local only); in live mode INTERNAL_API_TOKEN is mandatory.
 */
export function checkInternalAuth(req: Request): boolean {
  const token = internalToken();
  if (!token) return getMode() !== "live";
  return req.headers.get("authorization") === `Bearer ${token}`;
}
