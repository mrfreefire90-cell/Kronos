// Grok Bot service — research tasks via the official xAI API (OpenAI-compatible
// /v1/chat/completions with `response_format: json_schema`). Responses are validated with zod
// and passed through an anti-fabrication sanitizer before anyone may use them.
import { z } from "zod";
import { integrations } from "../config";
import { grokCost } from "../costs";
import { CompetitorAnalysisSchema, ProductResearchSchema } from "../schemas";

export const GROK_SYSTEM_PROMPT = `You are a research analyst for an ecommerce team.
Rules you MUST follow:
- Return ONLY JSON matching the provided schema.
- Never invent statistics, sales figures, prices, trends, store names, URLs or sources.
- Every number you return must be backed by an entry in "sources" with a real URL you actually found.
- When a value cannot be verified, return null for numbers and "unknown" for enums, and say so in "notes".
- Set "dataConfidence" to "verified" only if every claim has a source, "partial" if some do, otherwise "unknown".`;

export type GrokKind = "product_research" | "competitor_analysis";
const schemaFor = { product_research: ProductResearchSchema, competitor_analysis: CompetitorAnalysisSchema } as const;
export type GrokResult<K extends GrokKind> = z.infer<(typeof schemaFor)[K]>;

export interface GrokResponse<K extends GrokKind> {
  data: GrokResult<K>;
  warnings: string[];
  usage: { inputTokens: number; outputTokens: number; costUsd: number };
  model: string;
}

/**
 * Enforce "no data without sources": numeric claims are nulled out when there is no source
 * to back them, and confidence is downgraded. This runs even when the model claims success.
 */
export function sanitizeUnverified<K extends GrokKind>(kind: K, data: GrokResult<K>): { data: GrokResult<K>; warnings: string[] } {
  const warnings: string[] = [];
  const isUrl = (u: string) => /^https?:\/\/[^\s]+\.[^\s]+/.test(u);
  if (kind === "product_research") {
    const d = structuredClone(data) as z.infer<typeof ProductResearchSchema>;
    let unsourced = 0;
    for (const p of d.products) {
      p.sources = p.sources.filter((s) => isUrl(s.url));
      if (p.sources.length === 0) {
        if (p.supplierCostUsd !== null || p.suggestedPriceUsd !== null || p.trendEvidence !== null || p.demandSignal !== "unknown") {
          warnings.push(`"${p.name}": removed unsourced price/demand claims.`);
        }
        p.supplierCostUsd = null;
        p.suggestedPriceUsd = null;
        p.trendEvidence = null;
        p.demandSignal = "unknown";
        unsourced++;
      }
    }
    if (unsourced === d.products.length) d.dataConfidence = "unknown";
    else if (unsourced > 0 && d.dataConfidence === "verified") d.dataConfidence = "partial";
    return { data: d as GrokResult<K>, warnings };
  }
  const d = structuredClone(data) as z.infer<typeof CompetitorAnalysisSchema>;
  d.sources = d.sources.filter((s) => isUrl(s.url));
  if (d.sources.length === 0) {
    if (d.competitors.some((c) => c.priceUsd !== null) || d.priceRange.minUsd !== null || d.priceRange.maxUsd !== null) {
      warnings.push("Removed unsourced competitor prices.");
    }
    d.competitors.forEach((c) => (c.priceUsd = null));
    d.priceRange = { minUsd: null, maxUsd: null };
    d.saturation = "unknown";
    d.dataConfidence = "unknown";
  }
  d.competitors.forEach((c) => {
    if (c.url && !isUrl(c.url)) c.url = null;
  });
  return { data: d as GrokResult<K>, warnings };
}

function buildPrompt(kind: GrokKind, query: string, country: string) {
  if (kind === "product_research") {
    return `Find up to 5 dropshipping product candidates for the niche "${query}" targeting ${country}. Include supplier cost and retail price only if you can cite a source.`;
  }
  return `Analyze publicly available information about online stores selling "${query}" in ${country}: competitors, their public prices, positioning, strengths and weaknesses. Cite every source.`;
}

export async function grokResearch<K extends GrokKind>(
  kind: K,
  query: string,
  country = "US",
  fetchImpl: typeof fetch = fetch,
): Promise<GrokResponse<K>> {
  const cfg = integrations.grok();
  if (!cfg.apiKey) throw new Error("Grok is not configured (XAI_API_KEY missing).");
  const schema = schemaFor[kind];
  const jsonSchema = z.toJSONSchema(schema, { target: "draft-7" });

  const res = await fetchImpl(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      messages: [
        { role: "system", content: GROK_SYSTEM_PROMPT },
        { role: "user", content: buildPrompt(kind, query, country) },
      ],
      response_format: { type: "json_schema", json_schema: { name: kind, schema: jsonSchema, strict: true } },
    }),
  });
  if (!res.ok) {
    throw new Error(`Grok API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const body = (await res.json()) as any;
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Grok returned no message content.");
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(content);
  } catch {
    throw new Error("Grok returned invalid JSON.");
  }
  const parsed = schema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error(`Grok output failed schema validation: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  const { data, warnings } = sanitizeUnverified(kind, parsed.data as GrokResult<K>);
  const inputTokens = body?.usage?.prompt_tokens ?? 0;
  const outputTokens = body?.usage?.completion_tokens ?? 0;
  return {
    data,
    warnings,
    usage: { inputTokens, outputTokens, costUsd: grokCost(inputTokens, outputTokens) },
    model: body?.model ?? cfg.model,
  };
}

/**
 * Entry point used by agents. When GROK_BOT_URL is set, the Grok Bot runs as an independent
 * service (another instance of this app or a dedicated deployment) and is called over HTTP;
 * otherwise it runs in-process.
 */
export async function callGrokBot<K extends GrokKind>(kind: K, query: string, country = "US"): Promise<GrokResponse<K>> {
  const { botUrl } = integrations.grok();
  if (!botUrl) return grokResearch(kind, query, country);
  const res = await fetch(`${botUrl.replace(/\/$/, "")}/api/grok/research`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.INTERNAL_API_TOKEN ? { Authorization: `Bearer ${process.env.INTERNAL_API_TOKEN}` } : {}),
    },
    body: JSON.stringify({ kind, query, country }),
  });
  if (!res.ok) throw new Error(`Grok Bot service ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as GrokResponse<K>;
  // Re-validate across the service boundary.
  const parsed = schemaFor[kind].parse(body.data) as GrokResult<K>;
  return { ...body, data: sanitizeUnverified(kind, parsed).data };
}
