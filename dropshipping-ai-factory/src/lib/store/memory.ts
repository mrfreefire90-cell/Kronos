import type { AgentConfig, AgentId, AuditEntry, CredentialBlob, DailyMetric, FinancialSettings, LogEntry, PipelineRun, Task } from "../types";
import { DEFAULT_SETTINGS, type Store } from "./types";

/** In-process store used for demo mode and tests. State lives for the server process lifetime. */
export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private settings: FinancialSettings = structuredClone(DEFAULT_SETTINGS);
  private agentConfigs = new Map<AgentId, AgentConfig>();
  private runs = new Map<string, PipelineRun>();
  private tasks = new Map<string, Task>();
  private logs: LogEntry[] = [];
  private metrics = new Map<string, DailyMetric>();
  private leases = new Map<string, { owner: string; until: number }>();
  private audit: AuditEntry[] = [];
  private credentials = new Map<string, CredentialBlob>();

  async getSettings() {
    return structuredClone(this.settings);
  }
  async saveSettings(s: FinancialSettings) {
    this.settings = structuredClone(s);
    return this.getSettings();
  }
  async getAgentConfig(id: AgentId) {
    return this.agentConfigs.get(id) ?? { enabled: true };
  }
  async saveAgentConfig(id: AgentId, c: AgentConfig) {
    this.agentConfigs.set(id, c);
    return c;
  }
  async createRun(r: PipelineRun) {
    this.runs.set(r.id, structuredClone(r));
    return r;
  }
  async updateRun(id: string, patch: Partial<PipelineRun>) {
    const cur = this.runs.get(id);
    if (!cur) throw new Error(`Run ${id} not found`);
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    this.runs.set(id, next);
    return structuredClone(next);
  }
  async getRun(id: string) {
    const r = this.runs.get(id);
    return r ? structuredClone(r) : null;
  }
  async listRuns(limit = 50) {
    return [...this.runs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((r) => structuredClone(r));
  }
  async createTask(t: Task) {
    this.tasks.set(t.id, structuredClone(t));
    return t;
  }
  async updateTask(id: string, patch: Partial<Task>) {
    const cur = this.tasks.get(id);
    if (!cur) throw new Error(`Task ${id} not found`);
    const next = { ...cur, ...patch };
    this.tasks.set(id, next);
    return structuredClone(next);
  }
  async getTask(id: string) {
    const t = this.tasks.get(id);
    return t ? structuredClone(t) : null;
  }
  async listTasks(filter: { runId?: string; agentId?: AgentId; limit?: number } = {}) {
    return [...this.tasks.values()]
      .filter((t) => (!filter.runId || t.runId === filter.runId) && (!filter.agentId || t.agentId === filter.agentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .slice(0, filter.limit ?? 500)
      .map((t) => structuredClone(t));
  }
  async addLog(l: LogEntry) {
    this.logs.push(l);
    if (this.logs.length > 5000) this.logs.splice(0, this.logs.length - 5000);
  }
  async listLogs(filter: { agentId?: AgentId; taskId?: string; limit?: number } = {}) {
    return this.logs
      .filter((l) => (!filter.agentId || l.agentId === filter.agentId) && (!filter.taskId || l.taskId === filter.taskId))
      .slice(-(filter.limit ?? 200))
      .reverse();
  }
  async upsertDailyMetrics(m: DailyMetric[]) {
    for (const d of m) this.metrics.set(`${d.date}:${d.simulated}`, d);
  }
  async listDailyMetrics(since: string) {
    return [...this.metrics.values()].filter((d) => d.date >= since).sort((a, b) => a.date.localeCompare(b.date));
  }

  async claimRun(runId: string, owner: string, ttlMs: number) {
    const cur = this.leases.get(runId);
    const now = Date.now();
    if (cur && cur.owner !== owner && cur.until > now) return false;
    this.leases.set(runId, { owner, until: now + ttlMs });
    return true;
  }
  async releaseRun(runId: string, owner: string) {
    if (this.leases.get(runId)?.owner === owner) this.leases.delete(runId);
  }
  async addAudit(a: AuditEntry) {
    this.audit.push(structuredClone(a));
    if (this.audit.length > 10000) this.audit.splice(0, this.audit.length - 10000);
  }
  async listAudit(limit = 200) {
    return this.audit.slice(-limit).reverse().map((a) => structuredClone(a));
  }
  async listCredentialBlobs() {
    return [...this.credentials.values()].map((c) => ({ ...c }));
  }
  async saveCredentialBlob(b: CredentialBlob) {
    this.credentials.set(b.name, { ...b });
  }
  async deleteCredentialBlob(name: string) {
    this.credentials.delete(name);
  }
}
