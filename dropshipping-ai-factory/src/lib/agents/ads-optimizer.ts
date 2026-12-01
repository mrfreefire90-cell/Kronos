// ADS OPTIMIZER — computes CTR / CPM / CPA / ROAS / CVR from real (or, in demo, simulated)
// insights and proposes rule-based changes. Changes are applied only after approval.
import { clampBudget } from "../guardrails";
import { metaCampaignInsights, metaUpdateCampaign } from "../integrations/meta";
import { demoAdMetrics } from "../demo/data";
import type { AdMetrics, OptimizationProposal } from "../schemas";
import type { FinancialSettings } from "../types";
import { round2 } from "../util";
import type { AgentContext, AgentResult } from "./types";

export function computeAdKpis(m: AdMetrics) {
  return {
    ctr: m.impressions ? round2((m.clicks / m.impressions) * 100) : 0,
    cpm: m.impressions ? round2((m.spend / m.impressions) * 1000) : 0,
    cpa: m.purchases ? round2(m.spend / m.purchases) : null,
    roas: m.spend ? round2(m.purchaseValue / m.spend) : null,
    conversionRate: m.clicks ? round2((m.purchases / m.clicks) * 100) : 0,
  };
}

/** Minimum data before acting — avoids decisions on noise. */
export const MIN_SPEND_FOR_DECISION = 20;
export const MIN_IMPRESSIONS_FOR_CTR = 1000;

export function proposeOptimization(m: AdMetrics, s: FinancialSettings, otherBudgets = 0): OptimizationProposal {
  const k = computeAdKpis(m);
  const base = { campaignId: m.campaignId, metrics: k };
  if (m.spend < MIN_SPEND_FOR_DECISION) {
    return { ...base, action: "hold", reason: `Not enough data yet ($${m.spend} spent, need $${MIN_SPEND_FOR_DECISION}).`, newDailyBudget: null };
  }
  if (m.purchases === 0 && m.spend >= s.maxCpa * 2) {
    return { ...base, action: "pause", reason: `No purchases after $${m.spend} spend (≥ 2× max CPA $${s.maxCpa}).`, newDailyBudget: null };
  }
  if (k.cpa !== null && k.cpa > s.maxCpa * 1.5) {
    return { ...base, action: "pause", reason: `CPA $${k.cpa} is more than 1.5× max CPA $${s.maxCpa}.`, newDailyBudget: null };
  }
  if (k.cpa !== null && k.cpa > s.maxCpa) {
    return { ...base, action: "decrease_budget", reason: `CPA $${k.cpa} above max CPA $${s.maxCpa}.`, newDailyBudget: round2(clampBudget(s, m.dailyBudget * 0.7, otherBudgets)) };
  }
  if (k.roas !== null && k.roas >= s.targetRoas * 1.2) {
    const next = round2(clampBudget(s, m.dailyBudget * 1.2, otherBudgets));
    if (next > m.dailyBudget) {
      return { ...base, action: "scale_budget", reason: `ROAS ${k.roas} ≥ 1.2× target ${s.targetRoas}. Scaling +20% within budget caps.`, newDailyBudget: next };
    }
    return { ...base, action: "hold", reason: `ROAS ${k.roas} is strong but budget caps are reached.`, newDailyBudget: null };
  }
  if (m.impressions >= MIN_IMPRESSIONS_FOR_CTR && k.ctr < 0.8) {
    return { ...base, action: "refresh_creative", reason: `CTR ${k.ctr}% below 0.8% — creatives are not stopping the scroll.`, newDailyBudget: null };
  }
  return { ...base, action: "hold", reason: "KPIs within targets.", newDailyBudget: null };
}

export async function runAdsOptimizer(ctx: AgentContext): Promise<AgentResult> {
  const launched = ctx.prior.launch_campaign?.launched;
  if (!launched?.campaignId) throw new Error("No launched campaign to optimize.");
  const plan = ctx.prior.launch_campaign?.plan;
  const metrics =
    ctx.mode === "demo"
      ? demoAdMetrics(launched.campaignId, plan?.dailyBudgetUsd ?? 20, ctx.run.niche)
      : await metaCampaignInsights(launched.campaignId);
  const proposal = proposeOptimization(metrics, ctx.settings);
  await ctx.log(`Proposal: ${proposal.action} — ${proposal.reason}`);
  return { output: { metrics, proposal }, aiCost: 0, simulated: ctx.mode === "demo" };
}

export async function commitOptimization(ctx: AgentContext, preview: Record<string, any>): Promise<Record<string, unknown>> {
  const p = preview.proposal as OptimizationProposal;
  if (p.action === "hold" || p.action === "refresh_creative") return { applied: false, note: p.action === "refresh_creative" ? "Creative refresh requested from Creative Director." : "No change." };
  if (ctx.mode === "demo") {
    await ctx.log(`Simulated apply of "${p.action}" — nothing was sent to Meta.`);
    return { applied: true, simulated: true };
  }
  if (p.action === "pause") await metaUpdateCampaign(p.campaignId, { status: "PAUSED" });
  else if (p.newDailyBudget !== null) await metaUpdateCampaign(p.campaignId, { dailyBudgetUsd: p.newDailyBudget });
  await ctx.log(`Applied "${p.action}" to ${p.campaignId}.`);
  return { applied: true };
}
