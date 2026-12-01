import { getMode, isConfigured, type IntegrationName } from "@/lib/config";
import { json } from "@/lib/http";
import { ensureVaultLoaded } from "@/lib/vault";

export const dynamic = "force-dynamic";

const PROVIDERS: Array<{ id: IntegrationName; name: string; env: string[]; docs: string }> = [
  { id: "shopify", name: "Shopify Admin API", env: ["SHOPIFY_STORE_DOMAIN", "SHOPIFY_ADMIN_ACCESS_TOKEN", "SHOPIFY_API_VERSION"], docs: "https://shopify.dev/docs/api/admin-graphql" },
  { id: "meta", name: "Meta Marketing API", env: ["META_ACCESS_TOKEN", "META_AD_ACCOUNT_ID", "META_PIXEL_ID", "META_API_VERSION"], docs: "https://developers.facebook.com/docs/marketing-api" },
  { id: "grok", name: "Grok (xAI API)", env: ["XAI_API_KEY", "GROK_MODEL", "GROK_BOT_URL"], docs: "https://docs.x.ai/docs/api-reference" },
  { id: "claude", name: "Claude (Anthropic API)", env: ["ANTHROPIC_API_KEY", "CLAUDE_MODEL"], docs: "https://docs.claude.com/en/api/overview" },
  { id: "supabase", name: "Supabase", env: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"], docs: "https://supabase.com/docs" },
  { id: "n8n", name: "n8n", env: ["N8N_BASE_URL", "N8N_WEBHOOK_SECRET"], docs: "https://docs.n8n.io" },
  { id: "video", name: "Video generation provider", env: ["VIDEO_PROVIDER", "VIDEO_PROVIDER_API_URL", "VIDEO_PROVIDER_API_KEY"], docs: "https://www.remotion.dev/docs" },
];

/** Returns only whether each integration is configured — never the secret values. */
export async function GET() {
  await ensureVaultLoaded(0);
  return json({
    mode: getMode(),
    providers: PROVIDERS.map((p) => ({ ...p, configured: isConfigured(p.id) })),
  });
}
