// PROFIT CALCULATOR — deterministic unit economics. No AI involved: numbers in, numbers out.
import { ProfitInputSchema, type ProfitInput, type ProfitOutput } from "../schemas";
import { round2 } from "../util";
import type { AgentContext, AgentResult } from "./types";

export function calculateProfit(raw: Partial<ProfitInput> & Pick<ProfitInput, "sellingPrice" | "productCost" | "shippingCost" | "estimatedCpa">, minMarginPct: number, targetMarginPct = Math.max(minMarginPct, 25)): ProfitOutput {
  const i = ProfitInputSchema.parse(raw);
  const revenue = i.sellingPrice;
  const cogs = i.productCost + i.shippingCost;
  const pctFees = (i.paymentFeePct + i.platformFeePct) / 100;
  const fees = revenue * pctFees + i.paymentFeeFixed;
  const returnsReserve = (revenue * i.returnRatePct) / 100;
  const gross = revenue - cogs - fees - returnsReserve;
  const net = gross - i.estimatedCpa;
  const grossMarginPct = (gross / revenue) * 100;
  const netMarginPct = (net / revenue) * 100;

  // Price P such that net margin == target: P = (cogs + fixed + cpa) / (1 - pctFees - returns% - target%)
  const denom = 1 - pctFees - i.returnRatePct / 100 - targetMarginPct / 100;
  const recommendedPrice = denom > 0 ? (cogs + i.paymentFeeFixed + i.estimatedCpa) / denom : 0;

  const reasons: string[] = [];
  if (net <= 0) reasons.push("Negative net profit per order at the estimated CPA.");
  if (netMarginPct < minMarginPct) reasons.push(`Net margin ${netMarginPct.toFixed(1)}% below minimum ${minMarginPct}%.`);
  if (denom <= 0) reasons.push("Fees + returns + target margin exceed 100%; no price can reach the target.");
  if (gross > 0 && i.estimatedCpa > gross) reasons.push("Estimated CPA exceeds break-even CPA.");

  return {
    revenuePerOrder: round2(revenue),
    costOfGoods: round2(cogs),
    fees: round2(fees),
    returnsReserve: round2(returnsReserve),
    adCostPerOrder: round2(i.estimatedCpa),
    grossProfitPerOrder: round2(gross),
    netProfitPerOrder: round2(net),
    grossMarginPct: round2(grossMarginPct),
    netMarginPct: round2(netMarginPct),
    breakEvenCpa: round2(Math.max(0, gross)),
    breakEvenRoas: gross > 0 ? round2(revenue / gross) : null,
    recommendedPrice: round2(recommendedPrice),
    viable: net > 0 && netMarginPct >= minMarginPct,
    reasons,
  };
}

/** Picks the best researched product that has verifiable numbers, or uses manual overrides. */
export async function runProfitCalculator(ctx: AgentContext): Promise<AgentResult> {
  const research = ctx.prior.product_research;
  const competition = ctx.prior.competitor_analysis;
  const products: any[] = research?.products ?? [];
  const rank = { high: 3, medium: 2, low: 1, unknown: 0 } as Record<string, number>;
  const candidates = [...products].sort((a, b) => (rank[b.demandSignal] ?? 0) - (rank[a.demandSignal] ?? 0));
  const chosen = candidates.find((p) => p.supplierCostUsd != null) ?? candidates[0];
  if (!chosen) throw new Error("No product candidates to evaluate.");

  const o = ctx.runInput;
  const productCost = o.productCost ?? chosen.supplierCostUsd;
  if (productCost == null) {
    throw new Error(`Supplier cost for "${chosen.name}" is unknown (no verifiable source). Start the run with a manual productCost to continue.`);
  }
  const compPrices: number[] = (competition?.competitors ?? []).map((c: any) => c.priceUsd).filter((p: any) => typeof p === "number");
  const median = compPrices.length ? compPrices.sort((a, b) => a - b)[Math.floor(compPrices.length / 2)] : null;
  const sellingPrice = o.sellingPrice ?? chosen.suggestedPriceUsd ?? median;
  if (sellingPrice == null) throw new Error("Selling price unknown: no verified suggestion or competitor price. Provide sellingPrice manually.");

  const input = {
    sellingPrice,
    productCost,
    shippingCost: o.shippingCost ?? 4.5,
    estimatedCpa: o.estimatedCpa ?? ctx.settings.maxCpa * 0.6,
  };
  const result = calculateProfit(input, ctx.settings.minMarginPct);
  await ctx.log(`${chosen.name}: net ${result.netProfitPerOrder} USD/order, margin ${result.netMarginPct}%`);
  return {
    output: {
      product: chosen,
      assumptions: { ...input, shippingCostIsDefault: o.shippingCost == null, cpaIsEstimate: o.estimatedCpa == null, competitorMedianPrice: median },
      ...result,
    },
    aiCost: 0,
    simulated: ctx.mode === "demo",
  };
}
