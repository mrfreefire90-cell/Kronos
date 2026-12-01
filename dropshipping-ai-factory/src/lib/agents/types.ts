import type { AgentId, AppMode, FinancialSettings, PipelineRun, StageId, Task } from "../types";

export interface AgentContext {
  mode: AppMode;
  settings: FinancialSettings;
  run: PipelineRun;
  task: Task;
  /** Outputs of already-completed stages in this run. */
  prior: Partial<Record<StageId, Record<string, any>>>;
  /** Input the run was started with (niche, country, optional overrides). */
  runInput: Record<string, any>;
  log: (message: string, level?: "info" | "warn" | "error") => Promise<void>;
}

export interface AgentResult {
  output: Record<string, unknown>;
  /** AI usage cost in USD (0 for deterministic agents). */
  aiCost: number;
  simulated: boolean;
}

export interface AgentMeta {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  /** Which integrations this agent uses in live mode. */
  uses: Array<"grok" | "claude" | "shopify" | "meta" | "video" | "none">;
  color: string;
}
