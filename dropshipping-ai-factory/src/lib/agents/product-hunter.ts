// PRODUCT HUNTER — product/trend/demand research through the Grok Bot.
import { demoProductResearch } from "../demo/data";
import { callGrokBot } from "../integrations/grok";
import type { AgentContext, AgentResult } from "./types";

export async function runProductHunter(ctx: AgentContext): Promise<AgentResult> {
  const { niche, targetCountry = "US" } = ctx.runInput;
  if (ctx.mode === "demo") {
    const data = demoProductResearch(niche);
    await ctx.log(`Found ${data.products.length} simulated candidates for "${niche}".`);
    return { output: { ...data, warnings: [] }, aiCost: 0.012, simulated: true };
  }
  const res = await callGrokBot("product_research", niche, targetCountry);
  for (const w of res.warnings) await ctx.log(w, "warn");
  await ctx.log(`Grok returned ${res.data.products.length} candidates (confidence: ${res.data.dataConfidence}).`);
  return { output: { ...res.data, warnings: res.warnings, model: res.model }, aiCost: res.usage.costUsd, simulated: false };
}
