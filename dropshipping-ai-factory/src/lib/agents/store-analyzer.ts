// STORE ANALYZER — public competitor/store/pricing analysis through the Grok Bot, plus active
// competitor ads from the Meta Ad Library when Meta is connected.
import { isConfigured } from "../config";
import { demoCompetitors } from "../demo/data";
import { callGrokBot } from "../integrations/grok";
import { metaAdLibrarySearch, summarizeAdLibrary } from "../integrations/meta";
import type { AgentContext, AgentResult } from "./types";

export const AD_LIBRARY_COVERAGE_NOTE =
  "Meta Ad Library API returns commercial ads only for ads delivered in the EU/UK; elsewhere only social-issue/political ads. An empty result is not evidence of no competition.";

async function adLibrary(ctx: AgentContext, niche: string, country: string) {
  if (!isConfigured("meta")) return { status: "not_configured" as const };
  const countries = (process.env.META_AD_LIBRARY_COUNTRIES ?? country).split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
  try {
    const ads = await metaAdLibrarySearch(niche, countries);
    await ctx.log(`Ad Library: ${ads.length} active ads for "${niche}" in ${countries.join(",")}.`);
    return { status: "ok" as const, countries, ...summarizeAdLibrary(ads), coverageNote: AD_LIBRARY_COVERAGE_NOTE };
  } catch (e) {
    await ctx.log(`Ad Library unavailable: ${(e as Error).message}`, "warn");
    return { status: "error" as const, error: (e as Error).message, coverageNote: AD_LIBRARY_COVERAGE_NOTE };
  }
}

export async function runStoreAnalyzer(ctx: AgentContext): Promise<AgentResult> {
  const { niche, targetCountry = "US" } = ctx.runInput;
  if (ctx.mode === "demo") {
    const base = ctx.prior.product_research?.products?.[0]?.suggestedPriceUsd ?? 29.99;
    const data = demoCompetitors(niche, base);
    await ctx.log(`Analyzed ${data.competitors.length} simulated competitors.`);
    const advertisers = data.competitors.map((c, i) => ({ pageName: c.storeName, activeAds: 3 - i }));
    const adLibraryDemo = {
      status: "simulated",
      totalAdsFound: advertisers.reduce((a, x) => a + x.activeAds, 0),
      advertisers,
      samples: [],
      coverageNote: AD_LIBRARY_COVERAGE_NOTE,
    };
    return { output: { ...data, adLibrary: adLibraryDemo, warnings: [] }, aiCost: 0.009, simulated: true };
  }
  const [res, ads] = await Promise.all([callGrokBot("competitor_analysis", niche, targetCountry), adLibrary(ctx, niche, targetCountry)]);
  for (const w of res.warnings) await ctx.log(w, "warn");
  await ctx.log(`Analyzed ${res.data.competitors.length} competitors (confidence: ${res.data.dataConfidence}).`);
  return { output: { ...res.data, adLibrary: ads, warnings: res.warnings, model: res.model }, aiCost: res.usage.costUsd, simulated: false };
}
