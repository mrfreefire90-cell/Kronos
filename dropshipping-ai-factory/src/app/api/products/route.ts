import { getMode } from "@/lib/config";
import { handleError, json } from "@/lib/http";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Product cards: one per run that reached the profitability stage. */
export async function GET() {
  try {
    const store = getStore();
    const demo = getMode() === "demo";
    const [runs, tasks] = await Promise.all([store.listRuns(100), store.listTasks({ limit: 2000 })]);
    const products = runs
      .filter((r) => r.simulated === demo)
      .map((r) => {
        const mine = tasks.filter((t) => t.runId === r.id);
        const out = (stage: string) => mine.find((t) => t.stage === stage)?.output as any;
        const profit = out("profitability");
        if (!profit?.product) return null;
        const publish = mine.find((t) => t.stage === "publish_product");
        const launch = mine.find((t) => t.stage === "launch_campaign");
        const opt = out("optimization");
        const optimizerPaused = !!(opt?.applied && opt?.proposal?.action === "pause");
        return {
          runId: r.id,
          niche: r.niche,
          name: out("product_draft")?.draft?.title ?? profit.product.name,
          category: profit.product.category,
          price: profit.assumptions?.sellingPrice ?? null,
          cost: profit.assumptions?.productCost ?? null,
          netProfitPerOrder: profit.netProfitPerOrder ?? null,
          netMarginPct: profit.netMarginPct ?? null,
          demandSignal: profit.product.demandSignal,
          runStatus: r.status,
          haltReason: r.haltReason,
          published: publish?.status === "completed",
          productId: (publish?.output as any)?.published?.productId ?? null,
          campaign: launch?.status === "completed" ? { id: (launch.output as any)?.launched?.campaignId, dailyBudget: (launch.output as any)?.plan?.dailyBudgetUsd, paused: !!(launch.output as any)?.paused || optimizerPaused } : null,
          lastProposal: opt?.proposal ? { action: opt.proposal.action, roas: opt.proposal.metrics?.roas ?? null, cpa: opt.proposal.metrics?.cpa ?? null } : null,
          simulated: r.simulated,
          createdAt: r.createdAt,
        };
      })
      .filter(Boolean);
    return json({ simulated: demo, products });
  } catch (e) {
    return handleError(e);
  }
}
