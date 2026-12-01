import { getMode } from "@/lib/config";
import { getStore } from "@/lib/store";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";
export async function GET() {
  return json({ ok: true, mode: getMode(), store: getStore().kind, time: new Date().toISOString() });
}
