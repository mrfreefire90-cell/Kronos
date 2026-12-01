import type {
  AgentConfig,
  AuditEntry,
  CredentialBlob,
  AgentId,
  DailyMetric,
  FinancialSettings,
  LogEntry,
  PipelineRun,
  Task,
} from "../types";

export interface Store {
  readonly kind: "memory" | "supabase";
  getSettings(): Promise<FinancialSettings>;
  saveSettings(s: FinancialSettings): Promise<FinancialSettings>;

  getAgentConfig(id: AgentId): Promise<AgentConfig>;
  saveAgentConfig(id: AgentId, c: AgentConfig): Promise<AgentConfig>;

  createRun(r: PipelineRun): Promise<PipelineRun>;
  updateRun(id: string, patch: Partial<PipelineRun>): Promise<PipelineRun>;
  getRun(id: string): Promise<PipelineRun | null>;
  listRuns(limit?: number): Promise<PipelineRun[]>;

  createTask(t: Task): Promise<Task>;
  updateTask(id: string, patch: Partial<Task>): Promise<Task>;
  getTask(id: string): Promise<Task | null>;
  listTasks(filter?: { runId?: string; agentId?: AgentId; limit?: number }): Promise<Task[]>;

  addLog(l: LogEntry): Promise<void>;
  listLogs(filter?: { agentId?: AgentId; taskId?: string; limit?: number }): Promise<LogEntry[]>;

  upsertDailyMetrics(m: DailyMetric[]): Promise<void>;
  listDailyMetrics(sinceIsoDate: string): Promise<DailyMetric[]>;

  /** Task-queue lease: true if this owner now holds the run (atomic across instances on Supabase). */
  claimRun(runId: string, owner: string, ttlMs: number): Promise<boolean>;
  releaseRun(runId: string, owner: string): Promise<void>;

  /** Append-only audit trail. */
  addAudit(a: AuditEntry): Promise<void>;
  listAudit(limit?: number): Promise<AuditEntry[]>;

  /** Encrypted credential blobs (AES-256-GCM). Plaintext never reaches the store. */
  listCredentialBlobs(): Promise<CredentialBlob[]>;
  saveCredentialBlob(b: CredentialBlob): Promise<void>;
  deleteCredentialBlob(name: string): Promise<void>;
}

export const DEFAULT_SETTINGS: FinancialSettings = {
  dailyBudgetMax: 50,
  campaignBudgetMax: 30,
  maxCpa: 25,
  minMarginPct: 20,
  targetRoas: 2.5,
  aiSpendLimit: 10,
  emergencyStop: false,
  requireApproval: {
    reviewLaunch: true,
    publishProduct: true,
    launchCampaign: true,
    applyOptimization: true,
  },
  campaignLaunchStatus: "PAUSED",
};
