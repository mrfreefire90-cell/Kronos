// CEO AGENT — coordinates the pipeline (see pipeline/engine.ts), prepares the launch review
// for the human, derives each robot's state from real tasks, and writes run reports.
import type { AgentId, AgentState, PipelineRun, Task } from "../types";
import { round2 } from "../util";
import type { AgentContext, AgentResult } from "./types";

/** Launch review package shown to the user before anything external happens. */
export async function runLaunchReview(ctx: AgentContext): Promise<AgentResult> {
  const p = ctx.prior;
  const profit = p.profitability ?? {};
  const review = {
    product: profit.product?.name,
    price: profit.assumptions?.sellingPrice,
    netProfitPerOrder: profit.netProfitPerOrder,
    netMarginPct: profit.netMarginPct,
    breakEvenRoas: profit.breakEvenRoas,
    dataConfidence: {
      research: p.product_research?.dataConfidence ?? "unknown",
      competition: p.competitor_analysis?.dataConfidence ?? "unknown",
    },
    listingTitle: p.product_draft?.draft?.title,
    creativeAngles: p.ad_creatives?.angles?.length ?? 0,
    video: p.video_generation?.spec?.renderStatus,
    nextExternalActions: ["Publish product to Shopify", "Create Meta campaign", "Apply ad optimizations"],
    warnings: [
      ...(p.product_research?.warnings ?? []),
      ...(p.competitor_analysis?.warnings ?? []),
      ...(ctx.mode === "demo" ? ["DEMO MODE: all figures are simulated."] : []),
    ],
  };
  await ctx.log("Launch review prepared — waiting for human approval.");
  return { output: { review }, aiCost: 0, simulated: ctx.mode === "demo" };
}

const WORK_STATE: Record<AgentId, AgentState> = {
  ceo: "processing",
  product_hunter: "researching",
  store_analyzer: "researching",
  profit_calculator: "processing",
  shopify_builder: "processing",
  creative_director: "processing",
  video_generator: "processing",
  campaign_manager: "processing",
  ads_optimizer: "researching",
  order_manager: "researching",
};

export const COMPLETED_VISIBLE_MS = 90_000;

/** Derive a robot's animation state from its most recent real task. */
export function deriveAgentState(agentId: AgentId, tasks: Task[], now = Date.now()): AgentState {
  const mine = tasks.filter((t) => t.agentId === agentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (agentId === "ceo") {
    if (tasks.some((t) => t.status === "waiting_approval")) return "waiting_approval";
    if (tasks.some((t) => t.status === "running")) return "processing";
  }
  const t = mine[0];
  if (!t) return "idle";
  switch (t.status) {
    case "queued":
    case "running":
      return WORK_STATE[agentId];
    case "waiting_approval":
      return "waiting_approval";
    case "failed":
    case "blocked":
      return "error";
    case "completed": {
      const done = t.completedAt ? new Date(t.completedAt).getTime() : 0;
      return now - done < COMPLETED_VISIBLE_MS ? "completed" : "idle";
    }
    default:
      return "idle";
  }
}

export function runReport(run: PipelineRun, tasks: Task[]) {
  const mine = tasks.filter((t) => t.runId === run.id);
  const failed = mine.filter((t) => t.status === "failed" || t.status === "blocked");
  const out = (stage: string) => mine.find((t) => t.stage === stage && t.status === "completed")?.output as any;
  return {
    runId: run.id,
    niche: run.niche,
    status: run.status,
    simulated: run.simulated,
    stagesCompleted: mine.filter((t) => t.status === "completed").length,
    aiCostUsd: round2(mine.reduce((a, t) => a + t.cost, 0)),
    product: out("profitability")?.product?.name ?? null,
    netMarginPct: out("profitability")?.netMarginPct ?? null,
    publishedProductId: out("publish_product")?.published?.productId ?? null,
    campaignId: out("launch_campaign")?.launched?.campaignId ?? null,
    lastProposal: out("optimization")?.proposal ?? null,
    errors: failed.map((t) => ({ stage: t.stage, agent: t.agentId, errors: t.errorLogs })),
    haltReason: run.haltReason,
  };
}
