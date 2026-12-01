import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AgentConfig, AgentId, AuditEntry, CredentialBlob, DailyMetric, FinancialSettings, LogEntry, PipelineRun, Task } from "../types";
import { DEFAULT_SETTINGS, type Store } from "./types";

// Column mapping between the TypeScript domain model (camelCase) and SQL (snake_case).
// See supabase/migrations/0001_init.sql.
const runToRow = (r: Partial<PipelineRun>) =>
  strip({
    id: r.id,
    niche: r.niche,
    input: r.input,
    status: r.status,
    stage_index: r.stageIndex,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    halt_reason: r.haltReason,
    simulated: r.simulated,
  });
const rowToRun = (x: Record<string, any>): PipelineRun => ({
  id: x.id,
  niche: x.niche,
  input: x.input ?? {},
  status: x.status,
  stageIndex: x.stage_index,
  createdAt: x.created_at,
  updatedAt: x.updated_at,
  haltReason: x.halt_reason,
  simulated: x.simulated,
});
const taskToRow = (t: Partial<Task>) =>
  strip({
    id: t.id,
    run_id: t.runId,
    agent_id: t.agentId,
    stage: t.stage,
    status: t.status,
    input: t.input,
    output: t.output,
    created_at: t.createdAt,
    started_at: t.startedAt,
    completed_at: t.completedAt,
    error_logs: t.errorLogs,
    cost: t.cost,
    approval_status: t.approvalStatus,
    approval_key: t.approvalKey,
    simulated: t.simulated,
  });
const rowToTask = (x: Record<string, any>): Task => ({
  id: x.id,
  runId: x.run_id,
  agentId: x.agent_id,
  stage: x.stage,
  status: x.status,
  input: x.input ?? {},
  output: x.output,
  createdAt: x.created_at,
  startedAt: x.started_at,
  completedAt: x.completed_at,
  errorLogs: x.error_logs ?? [],
  cost: Number(x.cost ?? 0),
  approvalStatus: x.approval_status,
  approvalKey: x.approval_key,
  simulated: x.simulated,
});
const rowToMetric = (x: Record<string, any>): DailyMetric => ({
  date: x.date,
  revenue: Number(x.revenue),
  cogs: Number(x.cogs),
  adSpend: Number(x.ad_spend),
  aiCost: Number(x.ai_cost),
  fees: Number(x.fees),
  orders: x.orders,
  sessions: x.sessions,
  clicks: x.clicks,
  impressions: x.impressions,
  simulated: x.simulated,
});

function strip<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Supabase: ${res.error.message}`);
  return res.data;
}

/** Persistent store backed by Supabase Postgres. Uses the service-role key, server-side only. */
export class SupabaseStore implements Store {
  readonly kind = "supabase" as const;
  private db: SupabaseClient;
  constructor(url: string, serviceRoleKey: string) {
    this.db = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  }

  async getSettings(): Promise<FinancialSettings> {
    const data = check(await this.db.from("financial_settings").select("data").eq("id", 1).maybeSingle());
    return { ...DEFAULT_SETTINGS, ...((data as any)?.data ?? {}) };
  }
  async saveSettings(s: FinancialSettings) {
    check(await this.db.from("financial_settings").upsert({ id: 1, data: s, updated_at: new Date().toISOString() }));
    return s;
  }
  async getAgentConfig(id: AgentId): Promise<AgentConfig> {
    const data = check(await this.db.from("agent_configs").select("config").eq("agent_id", id).maybeSingle());
    return (data as any)?.config ?? { enabled: true };
  }
  async saveAgentConfig(id: AgentId, c: AgentConfig) {
    check(await this.db.from("agent_configs").upsert({ agent_id: id, config: c }));
    return c;
  }
  async createRun(r: PipelineRun) {
    check(await this.db.from("pipeline_runs").insert(runToRow(r)));
    return r;
  }
  async updateRun(id: string, patch: Partial<PipelineRun>) {
    const data = check(
      await this.db
        .from("pipeline_runs")
        .update(runToRow({ ...patch, updatedAt: new Date().toISOString() }))
        .eq("id", id)
        .select()
        .single(),
    );
    return rowToRun(data as any);
  }
  async getRun(id: string) {
    const data = check(await this.db.from("pipeline_runs").select().eq("id", id).maybeSingle());
    return data ? rowToRun(data as any) : null;
  }
  async listRuns(limit = 50) {
    const data = check(await this.db.from("pipeline_runs").select().order("created_at", { ascending: false }).limit(limit));
    return (data as any[]).map(rowToRun);
  }
  async createTask(t: Task) {
    check(await this.db.from("tasks").insert(taskToRow(t)));
    return t;
  }
  async updateTask(id: string, patch: Partial<Task>) {
    const data = check(await this.db.from("tasks").update(taskToRow(patch)).eq("id", id).select().single());
    return rowToTask(data as any);
  }
  async getTask(id: string) {
    const data = check(await this.db.from("tasks").select().eq("id", id).maybeSingle());
    return data ? rowToTask(data as any) : null;
  }
  async listTasks(filter: { runId?: string; agentId?: AgentId; limit?: number } = {}) {
    let q = this.db.from("tasks").select().order("created_at", { ascending: false }).limit(filter.limit ?? 500);
    if (filter.runId) q = q.eq("run_id", filter.runId);
    if (filter.agentId) q = q.eq("agent_id", filter.agentId);
    return (check(await q) as any[]).map(rowToTask);
  }
  async addLog(l: LogEntry) {
    check(
      await this.db.from("agent_logs").insert({
        id: l.id,
        at: l.at,
        agent_id: l.agentId,
        task_id: l.taskId,
        level: l.level,
        message: l.message,
      }),
    );
  }
  async listLogs(filter: { agentId?: AgentId; taskId?: string; limit?: number } = {}) {
    let q = this.db.from("agent_logs").select().order("at", { ascending: false }).limit(filter.limit ?? 200);
    if (filter.agentId) q = q.eq("agent_id", filter.agentId);
    if (filter.taskId) q = q.eq("task_id", filter.taskId);
    return (check(await q) as any[]).map((x) => ({
      id: x.id,
      at: x.at,
      agentId: x.agent_id,
      taskId: x.task_id,
      level: x.level,
      message: x.message,
    }));
  }
  async upsertDailyMetrics(m: DailyMetric[]) {
    if (!m.length) return;
    check(
      await this.db.from("daily_metrics").upsert(
        m.map((d) => ({
          date: d.date,
          revenue: d.revenue,
          cogs: d.cogs,
          ad_spend: d.adSpend,
          ai_cost: d.aiCost,
          fees: d.fees,
          orders: d.orders,
          sessions: d.sessions,
          clicks: d.clicks,
          impressions: d.impressions,
          simulated: d.simulated,
        })),
        { onConflict: "date,simulated" },
      ),
    );
  }
  async listDailyMetrics(since: string) {
    const data = check(await this.db.from("daily_metrics").select().gte("date", since).order("date"));
    return (data as any[]).map(rowToMetric);
  }

  async claimRun(runId: string, owner: string, ttlMs: number) {
    const now = new Date();
    // Atomic conditional update: succeeds only if the lease is free, expired, or already ours.
    const data = check(
      await this.db
        .from("pipeline_runs")
        .update({ locked_by: owner, locked_until: new Date(now.getTime() + ttlMs).toISOString() })
        .eq("id", runId)
        .or(`locked_until.is.null,locked_until.lt.${now.toISOString()},locked_by.eq.${owner}`)
        .select("id"),
    );
    return (data as any[]).length === 1;
  }
  async releaseRun(runId: string, owner: string) {
    check(await this.db.from("pipeline_runs").update({ locked_by: null, locked_until: null }).eq("id", runId).eq("locked_by", owner));
  }
  async addAudit(a: AuditEntry) {
    check(await this.db.from("audit_logs").insert({ id: a.id, at: a.at, actor: a.actor, action: a.action, target: a.target, details: a.details, ip: a.ip }));
  }
  async listAudit(limit = 200) {
    const data = check(await this.db.from("audit_logs").select().order("at", { ascending: false }).limit(limit));
    return (data as any[]).map((x) => ({ id: x.id, at: x.at, actor: x.actor, action: x.action, target: x.target, details: x.details ?? {}, ip: x.ip }));
  }
  async listCredentialBlobs() {
    const data = check(await this.db.from("encrypted_credentials").select());
    return (data as any[]).map((x) => ({ name: x.name, ciphertext: x.ciphertext, updatedAt: x.updated_at, updatedBy: x.updated_by }));
  }
  async saveCredentialBlob(b: CredentialBlob) {
    check(await this.db.from("encrypted_credentials").upsert({ name: b.name, ciphertext: b.ciphertext, updated_at: b.updatedAt, updated_by: b.updatedBy }));
  }
  async deleteCredentialBlob(name: string) {
    check(await this.db.from("encrypted_credentials").delete().eq("name", name));
  }
}
