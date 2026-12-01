import { z } from "zod";
import { handleError, json } from "@/lib/http";
import { pingProvider } from "@/lib/integrations/ping";
import { ensureVaultLoaded } from "@/lib/vault";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { provider } = z.object({ provider: z.enum(["grok", "claude", "shopify", "meta", "supabase", "n8n", "video"]) }).parse(await req.json());
    await ensureVaultLoaded(0);
    return json(await pingProvider(provider));
  } catch (e) {
    return handleError(e);
  }
}
