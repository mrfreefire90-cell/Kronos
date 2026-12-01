import { handleError, json } from "@/lib/http";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const limit = Math.min(1000, Number(new URL(req.url).searchParams.get("limit") ?? 300) || 300);
    return json({ entries: await getStore().listAudit(limit) });
  } catch (e) {
    return handleError(e);
  }
}
