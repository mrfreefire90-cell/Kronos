import { checkInternalAuth, handleError, json } from "@/lib/http";
import { grokResearch } from "@/lib/integrations/grok";
import { GrokResearchRequestSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Grok Bot service endpoint. The CEO Agent (or n8n) sends research tasks here; the response
 * is schema-validated JSON with unverifiable numbers removed. Protected by INTERNAL_API_TOKEN.
 */
export async function POST(req: Request) {
  if (!checkInternalAuth(req)) return json({ error: "unauthorized" }, 401);
  try {
    const { kind, query, country } = GrokResearchRequestSchema.parse(await req.json());
    return json(await grokResearch(kind, query, country));
  } catch (e) {
    const msg = (e as Error).message;
    if (/not configured/.test(msg)) return json({ error: "not_configured", message: msg }, 503);
    return handleError(e);
  }
}
