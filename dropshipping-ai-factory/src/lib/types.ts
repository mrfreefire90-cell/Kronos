// Shared domain types for Dropshipping AI Factory.

export const AGENT_IDS = [
  "ceo",
  "product_hunter",
  "store_analyzer",
  "profit_calculator",
  "shopify_builder",
  "creative_director",
  "video_generator",
  "campaign_manager",
  "ads_optimizer",
  "order_manager",
] as const;
export type AgentId = (typeof AGENT_IDS)[number];

/** Visual/runtime state of a robot. Derived from the agent's real tasks. */
export type AgentState =
  | "idle"
  | "researching"
  | "processing"
  | "waiting_approval"
  | "completed"
  | "error";

export type TaskStatus =
  | "queued"
  | "running"
  | "waiting_approval"
  | "completed"
  | "failed"
  | "rejected"
  | "blocked";

export type ApprovalStatus = "not_required" | "pending" | "approved" | "rejected";

export type ApprovalKey =
  | "reviewLaunch"
  | "publishProduct"
  | "launchCampaign"
  | "applyOptimization";

export interface Task {
  id: string;
  runId: string;
  agentId: AgentId;
  stage: StageId;
  status: TaskStatus;
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  errorLogs: string[];
  /** AI usage cost in USD for this task (ad spend is tracked in daily metrics). */
  cost: number;
  approvalStatus: ApprovalStatus;
  approvalKey: ApprovalKey | null;
  /** True when produced by demo mode. Simulated outputs are never real data. */
  simulated: boolean;
}

export type RunStatus = "running" | "waiting_approval" | "completed" | "failed" | "halted";

export interface PipelineRun {
  id: string;
  niche: string;
  /** Start parameters: niche, targetCountry and optional manual overrides. */
  input: Record<string, unknown>;
  status: RunStatus;
  stageIndex: number;
  createdAt: string;
  updatedAt: string;
  haltReason: string | null;
  simulated: boolean;
}

export type LogLevel = "info" | "warn" | "error";
export interface LogEntry {
  id: string;
  at: string;
  agentId: AgentId;
  taskId: string | null;
  level: LogLevel;
  message: string;
}

export interface FinancialSettings {
  dailyBudgetMax: number;
  campaignBudgetMax: number;
  maxCpa: number;
  minMarginPct: number;
  targetRoas: number;
  aiSpendLimit: number;
  emergencyStop: boolean;
  /** Which external actions require explicit human approval. */
  requireApproval: Record<ApprovalKey, boolean>;
  /** Status for newly created Meta campaigns. PAUSED is the safe default. */
  campaignLaunchStatus: "PAUSED" | "ACTIVE";
}

export interface AgentConfig {
  enabled: boolean;
  model?: string;
  notes?: string;
}

export const STAGE_IDS = [
  "product_research",
  "competitor_analysis",
  "profitability",
  "product_draft",
  "ad_creatives",
  "video_generation",
  "user_approval",
  "publish_product",
  "launch_campaign",
  "sales_tracking",
  "optimization",
] as const;
export type StageId = (typeof STAGE_IDS)[number];

export interface DailyMetric {
  date: string; // YYYY-MM-DD
  revenue: number;
  cogs: number;
  adSpend: number;
  aiCost: number;
  fees: number;
  orders: number;
  sessions: number;
  clicks: number;
  impressions: number;
  simulated: boolean;
}

export type AppMode = "demo" | "live";

export interface AuditEntry {
  id: string;
  at: string;
  /** Email of the signed-in user, "system" (worker / engine) or "n8n". */
  actor: string;
  action: string;
  target: string | null;
  details: Record<string, unknown>;
  ip: string | null;
}

/** One encrypted credential (e.g. XAI_API_KEY). `ciphertext` = base64(iv | tag | data). */
export interface CredentialBlob {
  name: string;
  ciphertext: string;
  updatedAt: string;
  updatedBy: string;
}
