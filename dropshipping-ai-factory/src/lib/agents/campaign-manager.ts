// CAMPAIGN MANAGER — prepares the Meta campaign plan; launches it only after approval and
// only if it passes the budget guardrails.
import { GuardrailError, assertCampaignBudget, clampBudget } from "../guardrails";
import { metaCreateCampaign } from "../integrations/meta";
import { CampaignPlanSchema, type CampaignPlan } from "../schemas";
import { getStore } from "../store";
import { newId } from "../util";
import type { AgentContext, AgentResult } from "./types";

/** Sum of daily budgets of campaigns launched by other runs that are still considered active. */
export async function otherActiveBudgets(excludeRunId: string): Promise<number> {
  const store = getStore();
  const tasks = await store.listTasks({ agentId: "campaign_manager" });
  // Campaigns the Ads Optimizer paused (after approval) no longer consume budget.
  const pausedRuns = new Set(
    (await store.listTasks({ agentId: "ads_optimizer" }))
      .filter((t) => t.status === "completed" && (t.output as any)?.applied && (t.output as any)?.proposal?.action === "pause")
      .map((t) => t.runId),
  );
  return tasks
    .filter((t) => t.runId !== excludeRunId && !pausedRuns.has(t.runId) && t.status === "completed" && (t.output as any)?.launched && !(t.output as any)?.paused)
    .reduce((acc, t) => acc + Number((t.output as any)?.plan?.dailyBudgetUsd ?? 0), 0);
}

export function buildCampaignPlan(args: { productName: string; country: string; category: string; dailyBudgetUsd: number; headlines: string[]; primaryTexts: string[] }): CampaignPlan {
  return CampaignPlanSchema.parse({
    name: `AIF | ${args.productName} | ${new Date().toISOString().slice(0, 10)}`,
    objective: "OUTCOME_SALES",
    dailyBudgetUsd: args.dailyBudgetUsd,
    // Broad targeting by default: interests are left empty on purpose rather than guessed.
    audiences: [
      { name: "Broad 18-65", ageMin: 18, ageMax: 65, countries: [args.country], interests: [] },
      { name: "Core 25-54", ageMin: 25, ageMax: 54, countries: [args.country], interests: [] },
    ],
    ads: args.headlines.slice(0, 3).map((h, i) => ({ headline: h, primaryText: args.primaryTexts[i % args.primaryTexts.length] })),
  });
}

export async function previewCampaign(ctx: AgentContext): Promise<AgentResult> {
  const draft = ctx.prior.product_draft?.draft;
  const creatives = ctx.prior.ad_creatives;
  if (!draft || !creatives) throw new Error("Draft or creatives missing.");
  const others = await otherActiveBudgets(ctx.run.id);
  const requested = ctx.runInput.dailyBudgetUsd ?? ctx.settings.campaignBudgetMax;
  const dailyBudgetUsd = clampBudget(ctx.settings, requested, others);
  if (dailyBudgetUsd <= 0) {
    throw new GuardrailError("DAILY_BUDGET", `No ad budget left: active campaigns already use $${others}/day of the $${ctx.settings.dailyBudgetMax} daily maximum.`);
  }
  const plan = buildCampaignPlan({
    productName: draft.title,
    country: ctx.runInput.targetCountry ?? "US",
    category: ctx.prior.profitability?.product?.category ?? "",
    dailyBudgetUsd,
    headlines: creatives.headlines,
    primaryTexts: creatives.primaryTexts,
  });
  assertCampaignBudget(ctx.settings, plan.dailyBudgetUsd, others);
  await ctx.log(`Campaign plan ready: $${plan.dailyBudgetUsd}/day, ${plan.audiences.length} audiences, launch status ${ctx.settings.campaignLaunchStatus}.`);
  return { output: { plan, launchStatus: ctx.settings.campaignLaunchStatus, otherActiveDailyBudgets: others }, aiCost: 0, simulated: ctx.mode === "demo" };
}

export async function commitCampaign(ctx: AgentContext, preview: Record<string, any>): Promise<Record<string, unknown>> {
  const plan = preview.plan as CampaignPlan;
  // Re-check guardrails at commit time: settings may have changed while waiting for approval.
  assertCampaignBudget(ctx.settings, plan.dailyBudgetUsd, await otherActiveBudgets(ctx.run.id));
  if (ctx.mode === "demo") {
    await ctx.log("Simulated launch — nothing was sent to Meta.");
    return { launched: { campaignId: `DEMO-${newId("cmp")}`, adSetIds: [], status: ctx.settings.campaignLaunchStatus, simulated: true } };
  }
  const res = await metaCreateCampaign(plan, ctx.settings.campaignLaunchStatus);
  await ctx.log(`Meta campaign created: ${res.campaignId} (${res.status}); ad sets: ${res.adSetIds.length}.`);
  return { launched: res };
}
