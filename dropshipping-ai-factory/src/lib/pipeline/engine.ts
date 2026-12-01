// Pipeline engine (driven by the CEO Agent). Step-based: each `advanceRun` call moves a run
// forward by at most one stage, so it works the same from the UI, an API client, or n8n.
import type { AgentContext } from "../agents/types";
import { runReport } from "../agents/ceo";
import { getMode } from "../config";
import { GuardrailError, aiSpendToday, assertAiBudget, assertNotHalted, needsApproval } from "../guardrails";
import { emitN8nEvent } from "../integrations/n8n";
import { metaUpdateCampaign } from "../integrations/meta";
import { audit } from "../audit";
import { log } from "../logger";
import { ensureVaultLoaded } from "../vault";
import { getStore } from "../store";
import type { PipelineRun, StageId, Task } from "../types";
import { newId, nowIso, round2 } from "../util";
import { STAGES } from "./stages";

const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  while (locks.has(key)) await locks.get(key)!.catch(() => undefined);
  const p = fn();
  locks.set(key, p);
  try {
    return await p;
  } finally {
    locks.delete(key);
  }
}

const demoDelay = () => {
  const ms = Number(process.env.DEMO_STEP_DELAY_MS ?? (getMode() === "demo" ? 1200 : 0));
  return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
};

export async function startRun(input: Record<string, unknown> & { niche: string }): Promise<PipelineRun> {
  const store = getStore();
  assertNotHalted(await store.getSettings());
  const now = nowIso();
  const run: PipelineRun = {
    id: newId("run"),
    niche: input.niche,
    input,
    status: "running",
    stageIndex: 0,
    createdAt: now,
    updatedAt: now,
    haltReason: null,
    simulated: getMode() === "demo",
  };
  await store.createRun(run);
  await log("ceo", `New run ${run.id} for niche "${run.niche}"${run.simulated ? " (DEMO)" : ""}.`);
  await audit("run.start", run.id, { input, simulated: run.simulated });
  return run;
}

async function buildContext(run: PipelineRun, task: Task): Promise<AgentContext> {
  const store = getStore();
  const tasks = await store.listTasks({ runId: run.id });
  const prior: AgentContext["prior"] = {};
  for (const t of [...tasks].reverse()) if (t.status === "completed" && t.output) prior[t.stage] = t.output as any;
  return {
    mode: run.simulated ? "demo" : "live",
    settings: await store.getSettings(),
    run,
    task,
    prior,
    runInput: run.input as any,
    log: (m, level = "info") => log(task.agentId, m, level, task.id),
  };
}

export interface AdvanceResult {
  run: PipelineRun;
  task: Task | null;
  message: string;
}

/** Unique id of this server instance, used as the task-queue lease owner. */
export const INSTANCE_ID = `inst_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
const LEASE_MS = 10 * 60_000; // long enough for the slowest AI call; released right after.

export function advanceRun(runId: string): Promise<AdvanceResult> {
  return withLock(runId, async () => {
    const store = getStore();
    // Cross-instance lease: only one worker/request processes a run at a time.
    if (!(await store.claimRun(runId, INSTANCE_ID, LEASE_MS))) {
      const run = await store.getRun(runId);
      if (!run) throw new Error(`Run ${runId} not found`);
      return { run, task: null, message: "Run is being processed by another worker." };
    }
    try {
      await ensureVaultLoaded();
      return await advanceUnlocked(runId);
    } finally {
      await store.releaseRun(runId, INSTANCE_ID);
    }
  });
}

async function advanceUnlocked(runId: string): Promise<AdvanceResult> {
  const store = getStore();
  let run = await store.getRun(runId);
  if (!run) throw new Error(`Run ${runId} not found`);
  const settings = await store.getSettings();
  if (settings.emergencyStop) return { run, task: null, message: "Emergency stop active." };
  if (run.status === "completed" || run.status === "failed" || run.status === "halted") {
    return { run, task: null, message: `Run is ${run.status}.` };
  }
  const stage = STAGES[run.stageIndex];
  const existing = (await store.listTasks({ runId })).find((t) => t.stage === stage.id);

  // --- Resume a stage that was waiting for approval ---
  if (existing && existing.status === "waiting_approval") {
    if (existing.approvalStatus === "pending") return { run, task: existing, message: "Waiting for approval." };
    if (existing.approvalStatus === "approved") return commitStage(run, existing);
  }
  if (existing && existing.status === "completed") {
    run = await moveNext(run);
    return { run, task: existing, message: "Stage already completed." };
  }
  if (existing && existing.status !== "waiting_approval") {
    return { run, task: existing, message: `Stage is ${existing.status}.` };
  }

  // --- Execute a new stage ---
  let task: Task = {
    id: newId("task"),
    runId,
    agentId: stage.agentId,
    stage: stage.id,
    status: "running",
    input: { niche: run.niche, stage: stage.id, ...(run.input as object) },
    output: null,
    createdAt: nowIso(),
    startedAt: nowIso(),
    completedAt: null,
    errorLogs: [],
    cost: 0,
    approvalStatus: "not_required",
    approvalKey: stage.approvalKey,
    simulated: run.simulated,
  };
  await store.createTask(task);
  await log("ceo", `Assigned "${stage.label}" to ${stage.agentId}.`, "info", task.id);

  try {
    assertNotHalted(settings);
    if (!run.simulated) assertAiBudget(settings, aiSpendToday(await store.listTasks()));
    const ctx = await buildContext(run, task);
    await demoDelay();
    const res = await stage.execute(ctx);
    const output = { ...res.output, ...(res.simulated ? { _simulated: true } : {}) };
    task = await store.updateTask(task.id, { output, cost: round2(res.aiCost * 10000) / 10000 });
    stage.gate?.(ctx, output);

    const wantsCommit = !!stage.commit && (stage.needsCommit ? stage.needsCommit(output) : true);
    if (!wantsCommit) return completeStage(run, task);
    if (needsApproval(settings, stage.approvalKey)) {
      task = await store.updateTask(task.id, { status: "waiting_approval", approvalStatus: "pending" });
      run = await store.updateRun(run.id, { status: "waiting_approval" });
      await log(stage.agentId, `Waiting for approval (${stage.approvalKey}).`, "warn", task.id);
      await emitN8nEvent("approval.requested", { runId: run.id, taskId: task.id, stage: stage.id, simulated: run.simulated });
      return { run, task, message: "Waiting for approval." };
    }
    return commitStage(run, task);
  } catch (e) {
    return failStage(run, task, e as Error);
  }
}

async function commitStage(run: PipelineRun, task: Task): Promise<AdvanceResult> {
  const store = getStore();
  const stage = STAGES.find((s) => s.id === task.stage)!;
  try {
    task = await store.updateTask(task.id, { status: "running" });
    run = await store.updateRun(run.id, { status: "running" });
    const ctx = await buildContext(run, task);
    assertNotHalted(ctx.settings);
    await demoDelay();
    const committed = await stage.commit!(ctx, (task.output ?? {}) as Record<string, any>);
    await audit(`external.${stage.id}`, task.id, { runId: run.id, simulated: run.simulated, result: committed });
    task = await store.updateTask(task.id, { output: { ...(task.output ?? {}), ...committed } });
    return completeStage(run, task);
  } catch (e) {
    return failStage(run, task, e as Error);
  }
}

async function completeStage(run: PipelineRun, task: Task): Promise<AdvanceResult> {
  const store = getStore();
  task = await store.updateTask(task.id, { status: "completed", completedAt: nowIso() });
  await log(task.agentId, `Completed "${task.stage}".`, "info", task.id);
  run = await moveNext(run);
  return { run, task, message: "Stage completed." };
}

async function moveNext(run: PipelineRun): Promise<PipelineRun> {
  const store = getStore();
  const next = run.stageIndex + 1;
  if (next >= STAGES.length) {
    run = await store.updateRun(run.id, { stageIndex: STAGES.length - 1, status: "completed" });
    const report = runReport(run, await store.listTasks({ runId: run.id }));
    await log("ceo", `Run ${run.id} completed. AI cost $${report.aiCostUsd}.`);
    await emitN8nEvent("run.completed", report);
    return run;
  }
  return store.updateRun(run.id, { stageIndex: next, status: "running" });
}

async function failStage(run: PipelineRun, task: Task, err: Error): Promise<AdvanceResult> {
  const store = getStore();
  const isGuard = err instanceof GuardrailError;
  task = await store.updateTask(task.id, {
    status: isGuard ? "blocked" : "failed",
    completedAt: nowIso(),
    errorLogs: [...task.errorLogs, `${nowIso()} ${isGuard ? `[${(err as GuardrailError).code}] ` : ""}${err.message}`],
  });
  run = await store.updateRun(run.id, {
    status: isGuard ? "halted" : "failed",
    haltReason: isGuard ? `${(err as GuardrailError).code}: ${err.message}` : err.message,
  });
  await log(task.agentId, err.message, "error", task.id);
  await log("ceo", `Detected ${isGuard ? "guardrail block" : "error"} in "${task.stage}" (${task.agentId}). Run ${run.status}.`, "error", task.id);
  await emitN8nEvent("run.error", { runId: run.id, stage: task.stage, error: err.message, simulated: run.simulated });
  return { run, task, message: err.message };
}

export async function decideApproval(taskId: string, decision: "approve" | "reject", note?: string): Promise<AdvanceResult> {
  const store = getStore();
  const task = await store.getTask(taskId);
  if (!task) throw new Error("Task not found");
  if (task.status !== "waiting_approval" || task.approvalStatus !== "pending") {
    throw new Error(`Task is not awaiting approval (status ${task.status}, approval ${task.approvalStatus}).`);
  }
  const settings = await store.getSettings();
  if (decision === "approve") assertNotHalted(settings);
  const run = (await store.getRun(task.runId))!;
  if (decision === "reject") {
    const t = await store.updateTask(taskId, {
      status: "rejected",
      approvalStatus: "rejected",
      completedAt: nowIso(),
      errorLogs: [...task.errorLogs, `${nowIso()} Rejected by user${note ? `: ${note}` : ""}`],
    });
    const r = await store.updateRun(run.id, { status: "halted", haltReason: `Rejected by user at "${task.stage}"${note ? `: ${note}` : ""}` });
    await log(task.agentId, "Rejected by user.", "warn", taskId);
    await audit("approval.reject", taskId, { stage: task.stage, approvalKey: task.approvalKey, note: note ?? null });
    return { run: r, task: t, message: "Rejected." };
  }
  await store.updateTask(taskId, { approvalStatus: "approved" });
  await log(task.agentId, `Approved by user${note ? `: ${note}` : ""}.`, "info", taskId);
  await audit("approval.approve", taskId, { stage: task.stage, approvalKey: task.approvalKey, note: note ?? null });
  return advanceRun(run.id);
}

/**
 * Emergency stop. Freezes every agent. In live mode it also pauses every Meta campaign this
 * app launched, so ad spend stops immediately.
 */
export async function setEmergencyStop(active: boolean) {
  const store = getStore();
  const settings = await store.getSettings();
  await store.saveSettings({ ...settings, emergencyStop: active });
  const runs = await store.listRuns(500);
  const paused: string[] = [];
  const pauseErrors: string[] = [];
  if (active) {
    for (const r of runs.filter((r) => r.status === "running" || r.status === "waiting_approval")) {
      await store.updateRun(r.id, { status: "halted", haltReason: "EMERGENCY_STOP" });
    }
    const launches = (await store.listTasks({ agentId: "campaign_manager" })).filter((t) => (t.output as any)?.launched?.campaignId);
    for (const t of launches) {
      const id = (t.output as any).launched.campaignId as string;
      if (t.simulated) {
        paused.push(`${id} (simulated)`);
      } else {
        try {
          await metaUpdateCampaign(id, { status: "PAUSED" });
          paused.push(id);
        } catch (e) {
          pauseErrors.push(`${id}: ${(e as Error).message}`);
        }
      }
      await store.updateTask(t.id, { output: { ...(t.output as object), paused: true } });
    }
    await log("ceo", `EMERGENCY STOP activated. Runs halted; campaigns paused: ${paused.length}.`, "error");
    await audit("emergency.activate", null, { paused, pauseErrors });
  } else {
    // Resume runs that were halted only because of the emergency stop.
    for (const r of runs.filter((r) => r.haltReason === "EMERGENCY_STOP")) {
      await store.updateRun(r.id, { status: "running", haltReason: null });
    }
    await log("ceo", "Emergency stop released. Halted runs resumed (paused campaigns stay paused).", "warn");
    await audit("emergency.release", null, {});
  }
  await emitN8nEvent("emergency_stop", { active, paused, pauseErrors });
  return { active, paused, pauseErrors };
}

export { STAGES };
export type { StageId };
