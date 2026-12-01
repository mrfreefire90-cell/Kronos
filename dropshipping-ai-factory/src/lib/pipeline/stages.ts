// The automation flow, in order. Each stage is owned by one agent.
// `execute` runs freely (research, drafts, previews). `commit` is the external action
// (spend money, publish, change something outside the app) and is gated by approval.
import { commitOptimization, runAdsOptimizer } from "../agents/ads-optimizer";
import { commitCampaign, previewCampaign } from "../agents/campaign-manager";
import { runLaunchReview } from "../agents/ceo";
import { runCreativeDirector } from "../agents/creative-director";
import { runOrderManager } from "../agents/order-manager";
import { runProductHunter } from "../agents/product-hunter";
import { runProfitCalculator } from "../agents/profit-calculator";
import { commitShopifyPublish, previewShopifyPublish, runShopifyDraft } from "../agents/shopify-builder";
import { runStoreAnalyzer } from "../agents/store-analyzer";
import type { AgentContext, AgentResult } from "../agents/types";
import { runVideoGenerator } from "../agents/video-generator";
import { assertMargin } from "../guardrails";
import type { AgentId, ApprovalKey, StageId } from "../types";

export interface StageDef {
  id: StageId;
  label: string;
  agentId: AgentId;
  execute: (ctx: AgentContext) => Promise<AgentResult>;
  /** Guardrail checked after the output is saved (so a blocked task still shows its numbers). */
  gate?: (ctx: AgentContext, executeOutput: Record<string, any>) => void;
  /** External side effect. Gated by `approvalKey` when that approval is required in settings. */
  commit?: (ctx: AgentContext, executeOutput: Record<string, any>) => Promise<Record<string, unknown>>;
  /** Whether a commit is needed for this particular output (e.g. "hold" needs no approval). */
  needsCommit?: (executeOutput: Record<string, any>) => boolean;
  approvalKey: ApprovalKey | null;
}

export const STAGES: StageDef[] = [
  { id: "product_research", label: "Product research", agentId: "product_hunter", execute: runProductHunter, approvalKey: null },
  { id: "competitor_analysis", label: "Competitor analysis", agentId: "store_analyzer", execute: runStoreAnalyzer, approvalKey: null },
  {
    id: "profitability",
    label: "Profitability",
    agentId: "profit_calculator",
    execute: runProfitCalculator,
    // Hard gate: never continue with a product below the configured minimum margin.
    gate: (ctx, out) => assertMargin(ctx.settings, Number(out.netMarginPct)),
    approvalKey: null,
  },
  { id: "product_draft", label: "Product creation", agentId: "shopify_builder", execute: runShopifyDraft, approvalKey: null },
  { id: "ad_creatives", label: "Ad generation", agentId: "creative_director", execute: runCreativeDirector, approvalKey: null },
  { id: "video_generation", label: "Video generation", agentId: "video_generator", execute: runVideoGenerator, approvalKey: null },
  {
    id: "user_approval",
    label: "User approval",
    agentId: "ceo",
    execute: runLaunchReview,
    commit: async () => ({ approvedForLaunch: true }),
    approvalKey: "reviewLaunch",
  },
  {
    id: "publish_product",
    label: "Publish product",
    agentId: "shopify_builder",
    execute: previewShopifyPublish,
    commit: (ctx) => commitShopifyPublish(ctx),
    approvalKey: "publishProduct",
  },
  {
    id: "launch_campaign",
    label: "Launch campaign",
    agentId: "campaign_manager",
    execute: previewCampaign,
    commit: commitCampaign,
    approvalKey: "launchCampaign",
  },
  { id: "sales_tracking", label: "Sales tracking", agentId: "order_manager", execute: runOrderManager, approvalKey: null },
  {
    id: "optimization",
    label: "Optimization",
    agentId: "ads_optimizer",
    execute: runAdsOptimizer,
    commit: commitOptimization,
    needsCommit: (o) => o?.proposal?.action !== "hold",
    approvalKey: "applyOptimization",
  },
];

export const stageIndex = (id: StageId) => STAGES.findIndex((s) => s.id === id);
