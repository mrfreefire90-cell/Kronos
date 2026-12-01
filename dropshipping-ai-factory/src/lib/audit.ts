import { headers } from "next/headers";
import { currentActor } from "./auth/server";
import { getStore } from "./store";
import { newId, nowIso } from "./util";

/** Append an audit entry. `actor` defaults to the signed-in user of the current request. */
export async function audit(action: string, target: string | null, details: Record<string, unknown> = {}, actor?: string) {
  let who = actor;
  let ip: string | null = null;
  try {
    who ??= await currentActor();
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
  } catch {
    who ??= "system"; // outside a request (worker, tests)
  }
  await getStore().addAudit({ id: newId("aud"), at: nowIso(), actor: who, action, target, details, ip });
}
