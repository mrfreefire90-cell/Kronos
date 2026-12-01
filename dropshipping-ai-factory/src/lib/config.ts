// Server-side configuration. NEVER import this file from client components:
// it reads secrets from process.env. Only booleans ("configured or not") leave the server.
if (typeof window !== "undefined") {
  throw new Error("config.ts is server-only and must never be bundled for the browser");
}
import type { AppMode } from "./types";
import { VAULT_NAMES, vaultValue } from "./vault";

/** Environment variable first; for credential names, fall back to the encrypted vault. */
const env = (k: string) => {
  const v = process.env[k];
  if (v && v.trim().length > 0) return v.trim();
  return VAULT_NAMES.has(k) ? vaultValue(k) : undefined;
};

export const fromEnvironment = (k: string) => !!process.env[k]?.trim();

export const integrations = {
  grok: () => ({
    apiKey: env("XAI_API_KEY"),
    baseUrl: env("XAI_BASE_URL") ?? "https://api.x.ai/v1",
    model: env("GROK_MODEL") ?? "grok-4",
    botUrl: env("GROK_BOT_URL"), // optional: run the Grok bot as a separate service
  }),
  claude: () => ({
    apiKey: env("ANTHROPIC_API_KEY"),
    model: env("CLAUDE_MODEL") ?? "claude-opus-5-5",
  }),
  shopify: () => ({
    storeDomain: env("SHOPIFY_STORE_DOMAIN"), // e.g. my-store.myshopify.com
    accessToken: env("SHOPIFY_ADMIN_ACCESS_TOKEN"),
    apiVersion: env("SHOPIFY_API_VERSION") ?? "2025-10",
  }),
  meta: () => ({
    accessToken: env("META_ACCESS_TOKEN"),
    adAccountId: env("META_AD_ACCOUNT_ID"), // act_XXXXXXXX
    pageId: env("META_PAGE_ID"),
    apiVersion: env("META_API_VERSION") ?? "v23.0",
  }),
  supabase: () => ({
    url: env("SUPABASE_URL"),
    serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY"),
  }),
  n8n: () => ({
    baseUrl: env("N8N_BASE_URL"),
    webhookSecret: env("N8N_WEBHOOK_SECRET"),
  }),
  video: () => ({
    provider: env("VIDEO_PROVIDER"), // e.g. "remotion-lambda" | "custom"
    apiUrl: env("VIDEO_PROVIDER_API_URL"),
    apiKey: env("VIDEO_PROVIDER_API_KEY"),
  }),
};

export type IntegrationName = keyof typeof integrations;

export function isConfigured(name: IntegrationName): boolean {
  switch (name) {
    case "grok":
      return !!integrations.grok().apiKey;
    case "claude":
      return !!integrations.claude().apiKey;
    case "shopify": {
      const s = integrations.shopify();
      return !!(s.storeDomain && s.accessToken);
    }
    case "meta": {
      const m = integrations.meta();
      return !!(m.accessToken && m.adAccountId);
    }
    case "supabase": {
      const s = integrations.supabase();
      return !!(s.url && s.serviceRoleKey);
    }
    case "n8n":
      return !!integrations.n8n().baseUrl;
    case "video": {
      const v = integrations.video();
      return !!(v.provider && v.apiUrl);
    }
  }
}

/**
 * APP_MODE=live enables real integrations. Anything else (or missing) runs demo mode,
 * where every output is simulated and clearly flagged.
 */
export function getMode(): AppMode {
  return env("APP_MODE") === "live" ? "live" : "demo";
}

export function internalToken(): string | undefined {
  return env("INTERNAL_API_TOKEN");
}
