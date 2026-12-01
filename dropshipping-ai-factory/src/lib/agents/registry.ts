import type { AgentId } from "../types";
import type { AgentMeta } from "./types";

export const AGENTS: Record<AgentId, AgentMeta> = {
  ceo: { id: "ceo", name: "CEO Agent", role: "Orchestrator", description: "Coordinates all agents, assigns tasks, detects errors and generates reports.", uses: ["none"], color: "#ffd166" },
  product_hunter: { id: "product_hunter", name: "Product Hunter", role: "Research", description: "Researches products, trends and demand (via Grok Bot).", uses: ["grok"], color: "#39ff88" },
  store_analyzer: { id: "store_analyzer", name: "Store Analyzer", role: "Research", description: "Analyzes public store info, products, prices and competitors (via Grok Bot).", uses: ["grok"], color: "#4cc9f0" },
  profit_calculator: { id: "profit_calculator", name: "Profit Calculator", role: "Finance", description: "Calculates costs, shipping, ads, fees, margins and net profit.", uses: ["none"], color: "#90e0ef" },
  shopify_builder: { id: "shopify_builder", name: "Shopify Builder", role: "Store", description: "Creates product drafts (titles, descriptions, image prompts, prices) and publishes them.", uses: ["claude", "shopify"], color: "#95bf47" },
  creative_director: { id: "creative_director", name: "Creative Director", role: "Creative", description: "Generates ad concepts, hooks, scripts and visual prompts.", uses: ["claude"], color: "#f72585" },
  video_generator: { id: "video_generator", name: "Video Generator", role: "Creative", description: "Builds Remotion ad video compositions and submits them to connected providers.", uses: ["video"], color: "#b5179e" },
  campaign_manager: { id: "campaign_manager", name: "Campaign Manager", role: "Ads", description: "Prepares campaigns, audiences, budgets and Meta ads.", uses: ["meta"], color: "#4361ee" },
  ads_optimizer: { id: "ads_optimizer", name: "Ads Optimizer", role: "Ads", description: "Analyzes CTR, CPA, CPM, ROAS and conversions; proposes data-driven changes.", uses: ["meta"], color: "#7209b7" },
  order_manager: { id: "order_manager", name: "Order Manager", role: "Operations", description: "Monitors orders, inventory, fulfillment and shipping status.", uses: ["shopify"], color: "#ff9f1c" },
};
