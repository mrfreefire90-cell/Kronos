// JSON schemas (zod) for every agent input/output and API payload.
// The same schemas are sent to Grok/Claude as structured-output contracts and used to
// validate whatever comes back, so malformed AI output is rejected instead of trusted.
import { z } from "zod";

export const SourceSchema = z.object({
  title: z.string(),
  url: z.string(),
});

export const DataConfidence = z.enum(["verified", "partial", "unknown"]);
export const Level = z.enum(["high", "medium", "low", "unknown"]);

// ---------- Product Hunter ----------
export const ProductCandidateSchema = z.object({
  name: z.string(),
  category: z.string(),
  description: z.string(),
  supplierCostUsd: z.number().nullable().describe("null if not verifiable"),
  suggestedPriceUsd: z.number().nullable().describe("null if not verifiable"),
  demandSignal: Level,
  trendEvidence: z.string().nullable().describe("Evidence with a source, or null"),
  sources: z.array(SourceSchema),
});
export const ProductResearchSchema = z.object({
  products: z.array(ProductCandidateSchema),
  dataConfidence: DataConfidence,
  notes: z.string(),
});
export type ProductResearch = z.infer<typeof ProductResearchSchema>;

// ---------- Store Analyzer ----------
export const CompetitorSchema = z.object({
  storeName: z.string(),
  url: z.string().nullable(),
  priceUsd: z.number().nullable(),
  positioning: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
});
export const CompetitorAnalysisSchema = z.object({
  competitors: z.array(CompetitorSchema),
  priceRange: z.object({ minUsd: z.number().nullable(), maxUsd: z.number().nullable() }),
  saturation: Level,
  sources: z.array(SourceSchema),
  dataConfidence: DataConfidence,
  notes: z.string(),
});
export type CompetitorAnalysis = z.infer<typeof CompetitorAnalysisSchema>;

// ---------- Profit Calculator ----------
export const ProfitInputSchema = z.object({
  sellingPrice: z.number().positive(),
  productCost: z.number().nonnegative(),
  shippingCost: z.number().nonnegative(),
  paymentFeePct: z.number().min(0).max(100).default(2.9),
  paymentFeeFixed: z.number().min(0).default(0.3),
  platformFeePct: z.number().min(0).max(100).default(0),
  estimatedCpa: z.number().nonnegative(),
  returnRatePct: z.number().min(0).max(100).default(3),
});
export type ProfitInput = z.infer<typeof ProfitInputSchema>;

export const ProfitOutputSchema = z.object({
  revenuePerOrder: z.number(),
  costOfGoods: z.number(),
  fees: z.number(),
  returnsReserve: z.number(),
  adCostPerOrder: z.number(),
  grossProfitPerOrder: z.number(),
  netProfitPerOrder: z.number(),
  grossMarginPct: z.number(),
  netMarginPct: z.number(),
  breakEvenCpa: z.number(),
  breakEvenRoas: z.number().nullable(),
  recommendedPrice: z.number(),
  viable: z.boolean(),
  reasons: z.array(z.string()),
});
export type ProfitOutput = z.infer<typeof ProfitOutputSchema>;

// ---------- Shopify Builder ----------
export const ProductDraftSchema = z.object({
  title: z.string().min(3).max(255),
  descriptionHtml: z.string(),
  bulletPoints: z.array(z.string()),
  tags: z.array(z.string()),
  priceUsd: z.number().positive(),
  compareAtPriceUsd: z.number().positive().nullable(),
  imagePrompts: z.array(z.string()),
  seoTitle: z.string().max(70),
  seoDescription: z.string().max(320),
});
export type ProductDraft = z.infer<typeof ProductDraftSchema>;

// ---------- Creative Director ----------
export const CreativeAngleSchema = z.object({
  hook: z.string(),
  script: z.string(),
  visualPrompt: z.string(),
  cta: z.string(),
});
export const CreativePackSchema = z.object({
  angles: z.array(CreativeAngleSchema).min(1),
  primaryTexts: z.array(z.string()).min(1),
  headlines: z.array(z.string()).min(1),
});
export type CreativePack = z.infer<typeof CreativePackSchema>;

// ---------- Video Generator ----------
export const VideoSpecSchema = z.object({
  compositionId: z.literal("AdVideo"),
  fps: z.number().int().positive(),
  durationInFrames: z.number().int().positive(),
  width: z.number().int(),
  height: z.number().int(),
  props: z.object({
    productName: z.string(),
    hooks: z.array(z.string()),
    price: z.string(),
    cta: z.string(),
    accent: z.string(),
  }),
  renderStatus: z.enum(["spec_ready", "rendered", "provider_submitted"]),
  outputUrl: z.string().nullable(),
});
export type VideoSpec = z.infer<typeof VideoSpecSchema>;

// ---------- Campaign Manager ----------
export const AudienceSchema = z.object({
  name: z.string(),
  ageMin: z.number().int().min(18).max(65),
  ageMax: z.number().int().min(18).max(65),
  countries: z.array(z.string().length(2)),
  interests: z.array(z.string()),
});
export const CampaignPlanSchema = z.object({
  name: z.string(),
  objective: z.literal("OUTCOME_SALES"),
  dailyBudgetUsd: z.number().positive(),
  audiences: z.array(AudienceSchema).min(1),
  ads: z.array(z.object({ headline: z.string(), primaryText: z.string() })).min(1),
});
export type CampaignPlan = z.infer<typeof CampaignPlanSchema>;

// ---------- Ads Optimizer ----------
export const AdMetricsSchema = z.object({
  campaignId: z.string(),
  spend: z.number(),
  impressions: z.number(),
  clicks: z.number(),
  purchases: z.number(),
  purchaseValue: z.number(),
  dailyBudget: z.number(),
});
export type AdMetrics = z.infer<typeof AdMetricsSchema>;

export const OptimizationProposalSchema = z.object({
  action: z.enum(["pause", "scale_budget", "decrease_budget", "refresh_creative", "hold"]),
  campaignId: z.string(),
  reason: z.string(),
  newDailyBudget: z.number().nullable(),
  metrics: z.object({
    ctr: z.number(),
    cpm: z.number(),
    cpa: z.number().nullable(),
    roas: z.number().nullable(),
    conversionRate: z.number(),
  }),
});
export type OptimizationProposal = z.infer<typeof OptimizationProposalSchema>;

// ---------- API payloads ----------
export const StartPipelineSchema = z.object({
  niche: z.string().min(2).max(120),
  targetCountry: z.string().length(2).default("US"),
  // Optional manual overrides (used when research cannot verify a number).
  productCost: z.number().nonnegative().optional(),
  sellingPrice: z.number().positive().optional(),
  shippingCost: z.number().nonnegative().optional(),
  estimatedCpa: z.number().nonnegative().optional(),
  dailyBudgetUsd: z.number().positive().optional(),
});

export const ApprovalDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional(),
});

export const FinancialSettingsSchema = z.object({
  dailyBudgetMax: z.number().min(0),
  campaignBudgetMax: z.number().min(0),
  maxCpa: z.number().min(0),
  minMarginPct: z.number().min(0).max(100),
  targetRoas: z.number().min(0),
  aiSpendLimit: z.number().min(0),
  emergencyStop: z.boolean(),
  requireApproval: z.object({
    reviewLaunch: z.boolean(),
    publishProduct: z.boolean(),
    launchCampaign: z.boolean(),
    applyOptimization: z.boolean(),
  }),
  campaignLaunchStatus: z.enum(["PAUSED", "ACTIVE"]),
});

export const GrokResearchRequestSchema = z.object({
  kind: z.enum(["product_research", "competitor_analysis"]),
  query: z.string().min(2).max(500),
  country: z.string().length(2).default("US"),
});
