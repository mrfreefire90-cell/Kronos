// Connection tests for the Settings > Connections page. Each test performs a real, read-only
// call against the provider. Nothing here returns or logs secrets.
import { integrations, isConfigured, type IntegrationName } from "../config";
import { claudePing } from "./claude";
import { metaPing } from "./meta";
import { shopifyPing } from "./shopify";

export interface PingResult {
  provider: IntegrationName;
  configured: boolean;
  ok: boolean;
  detail: string;
  testedAt: string;
}

async function withTimeout<T>(p: Promise<T>, ms = 10000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`timeout after ${ms}ms`)), ms))]);
}

export async function pingProvider(provider: IntegrationName): Promise<PingResult> {
  const base = { provider, configured: isConfigured(provider), testedAt: new Date().toISOString() };
  if (!base.configured) return { ...base, ok: false, detail: "Not configured — set the environment variables listed in .env.example." };
  try {
    switch (provider) {
      case "grok": {
        const g = integrations.grok();
        const r = await withTimeout(fetch(`${g.baseUrl}/models`, { headers: { Authorization: `Bearer ${g.apiKey}` } }));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return { ...base, ok: true, detail: `xAI API reachable (model configured: ${g.model}).` };
      }
      case "claude": {
        await withTimeout(claudePing());
        return { ...base, ok: true, detail: `Anthropic API reachable (model configured: ${integrations.claude().model}).` };
      }
      case "shopify": {
        const r = await withTimeout(shopifyPing());
        return { ...base, ok: true, detail: `Connected to shop "${r.shop}".` };
      }
      case "meta": {
        const r = await withTimeout(metaPing());
        return { ...base, ok: true, detail: `Ad account "${r.account}" (status ${r.accountStatus}).` };
      }
      case "supabase": {
        const s = integrations.supabase();
        const r = await withTimeout(
          fetch(`${s.url}/rest/v1/financial_settings?select=id&limit=1`, {
            headers: { apikey: s.serviceRoleKey!, Authorization: `Bearer ${s.serviceRoleKey}` },
          }),
        );
        if (!r.ok) throw new Error(`HTTP ${r.status} (did you run the migrations?)`);
        return { ...base, ok: true, detail: "Supabase reachable and schema present." };
      }
      case "n8n": {
        const r = await withTimeout(fetch(`${integrations.n8n().baseUrl!.replace(/\/$/, "")}/healthz`));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return { ...base, ok: true, detail: "n8n health endpoint OK." };
      }
      case "video": {
        const v = integrations.video();
        const r = await withTimeout(fetch(v.apiUrl!, { method: "GET", headers: v.apiKey ? { Authorization: `Bearer ${v.apiKey}` } : {} }));
        return { ...base, ok: r.status < 500, detail: `Provider "${v.provider}" responded HTTP ${r.status}.` };
      }
    }
  } catch (e) {
    return { ...base, ok: false, detail: (e as Error).message };
  }
}
