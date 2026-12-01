import { beforeEach, describe, expect, it, vi } from "vitest";
import { deriveAgentState, runReport } from "@/lib/agents/ceo";
import { advanceRun, decideApproval, setEmergencyStop, startRun, STAGES } from "@/lib/pipeline/engine";
import { setStore, getStore } from "@/lib/store";
import { MemoryStore } from "@/lib/store/memory";
import type { Task } from "@/lib/types";

async function driveUntilBlocked(runId: string, max = 30) {
  for (let i = 0; i < max; i++) {
    const r = await advanceRun(runId);
    if (r.run.status !== "running") return r;
  }
  throw new Error("did not settle");
}

describe("pipeline engine (demo mode)", () => {
  beforeEach(() => {
    vi.stubEnv("APP_MODE", "demo");
    vi.stubEnv("DEMO_STEP_DELAY_MS", "0");
    vi.stubEnv("N8N_BASE_URL", "");
    setStore(new MemoryStore());
  });

  it("runs the full flow, stopping at every configured approval", async () => {
    const run = await startRun({ niche: "pet care", targetCountry: "US", productCost: 6, sellingPrice: 39.99 });
    expect(run.simulated).toBe(true);

    let r = await driveUntilBlocked(run.id);
    expect(r.run.status).toBe("waiting_approval");
    expect(r.task!.stage).toBe("user_approval");
    expect(r.task!.approvalStatus).toBe("pending");

    // Every completed task carries the full task contract.
    const tasks = await getStore().listTasks({ runId: run.id });
    for (const t of tasks) {
      for (const k of ["id", "agentId", "status", "input", "output", "createdAt", "completedAt", "errorLogs", "cost", "approvalStatus"]) {
        expect(t).toHaveProperty(k);
      }
      expect(t.simulated).toBe(true);
    }

    const approvalsSeen: string[] = [];
    for (let i = 0; i < 6 && r.run.status === "waiting_approval"; i++) {
      approvalsSeen.push(r.task!.stage);
      r = await decideApproval(r.task!.id, "approve");
      if (r.run.status === "running") r = await driveUntilBlocked(r.run.id);
    }
    expect(approvalsSeen.slice(0, 3)).toEqual(["user_approval", "publish_product", "launch_campaign"]);
    expect(r.run.status).toBe("completed");

    const all = await getStore().listTasks({ runId: run.id });
    const stages = new Set(all.filter((t) => t.status === "completed").map((t) => t.stage));
    for (const s of STAGES) expect(stages.has(s.id)).toBe(true);

    const published = all.find((t) => t.stage === "publish_product")!.output as any;
    expect(published.published.simulated).toBe(true);
    const launched = all.find((t) => t.stage === "launch_campaign")!.output as any;
    expect(launched.launched.status).toBe("PAUSED");
    expect(launched.plan.dailyBudgetUsd).toBeLessThanOrEqual(30);

    const report = runReport(r.run, all);
    expect(report.simulated).toBe(true);
    expect(report.errors).toEqual([]);
  });

  it("rejecting an approval halts the run and nothing external is executed", async () => {
    const run = await startRun({ niche: "kitchen", productCost: 5, sellingPrice: 35 });
    const r = await driveUntilBlocked(run.id);
    const rej = await decideApproval(r.task!.id, "reject", "not convinced");
    expect(rej.run.status).toBe("halted");
    expect(rej.task!.status).toBe("rejected");
    const after = await advanceRun(run.id);
    expect(after.task).toBeNull();
    const stages = (await getStore().listTasks({ runId: run.id })).map((t) => t.stage);
    expect(stages).not.toContain("publish_product");
  });

  it("blocks products below the minimum margin", async () => {
    const run = await startRun({ niche: "gadgets", productCost: 30, sellingPrice: 35 });
    const r = await driveUntilBlocked(run.id);
    expect(r.run.status).toBe("halted");
    expect(r.run.haltReason).toMatch(/MARGIN_TOO_LOW/);
    expect(r.task!.status).toBe("blocked");
    expect(r.task!.errorLogs[0]).toMatch(/below the configured minimum/);
  });

  it("emergency stop freezes runs and pauses launched campaigns", async () => {
    const run = await startRun({ niche: "fitness", productCost: 6, sellingPrice: 45 });
    const store = getStore();
    await store.saveSettings({ ...(await store.getSettings()), requireApproval: { reviewLaunch: false, publishProduct: false, launchCampaign: false, applyOptimization: true } });
    let r = await driveUntilBlocked(run.id);
    expect(r.task!.stage).toBe("optimization");
    const res = await setEmergencyStop(true);
    expect(res.paused.length).toBe(1);
    r = await advanceRun(run.id);
    expect(r.message).toMatch(/Emergency/);
    expect((await store.getRun(run.id))!.status).toBe("halted");
    await expect(startRun({ niche: "x" })).rejects.toThrow(/Emergency/);
    await setEmergencyStop(false);
    expect((await store.getRun(run.id))!.status).toBe("running");
  });

  it("enforces the total daily ad budget across runs", async () => {
    const store = getStore();
    await store.saveSettings({ ...(await store.getSettings()), dailyBudgetMax: 50, campaignBudgetMax: 30, requireApproval: { reviewLaunch: false, publishProduct: false, launchCampaign: false, applyOptimization: true } });
    const budgets: number[] = [];
    for (const niche of ["a1", "b2"]) {
      const run = await startRun({ niche, productCost: 5, sellingPrice: 45 });
      await driveUntilBlocked(run.id);
      const launch = (await store.listTasks({ runId: run.id })).find((t) => t.stage === "launch_campaign")!;
      budgets.push((launch.output as any).plan.dailyBudgetUsd);
    }
    expect(budgets).toEqual([30, 20]); // second campaign clamped to what is left
    const third = await startRun({ niche: "c3", productCost: 5, sellingPrice: 45 });
    const r = await driveUntilBlocked(third.id);
    expect(r.run.status).toBe("halted");
    expect(r.run.haltReason).toMatch(/DAILY_BUDGET/);
  });

  it("cannot approve a task that is not pending", async () => {
    const run = await startRun({ niche: "toys", productCost: 4, sellingPrice: 30 });
    await advanceRun(run.id);
    const t = (await getStore().listTasks({ runId: run.id }))[0];
    await expect(decideApproval(t.id, "approve")).rejects.toThrow(/not awaiting approval/);
  });
});

describe("robot state derivation", () => {
  const base = { runId: "r", input: {}, output: null, startedAt: null, errorLogs: [], cost: 0, approvalKey: null, simulated: true, stage: "product_research" } as const;
  const t = (o: Partial<Task>): Task => ({ ...base, id: Math.random().toString(), agentId: "product_hunter", status: "completed", createdAt: new Date().toISOString(), completedAt: new Date().toISOString(), approvalStatus: "not_required", ...o }) as Task;

  it("maps task status to robot animation state", () => {
    expect(deriveAgentState("product_hunter", [])).toBe("idle");
    expect(deriveAgentState("product_hunter", [t({ status: "running" })])).toBe("researching");
    expect(deriveAgentState("profit_calculator", [t({ agentId: "profit_calculator", status: "running" })])).toBe("processing");
    expect(deriveAgentState("product_hunter", [t({ status: "failed" })])).toBe("error");
    expect(deriveAgentState("product_hunter", [t({ status: "completed" })])).toBe("completed");
    expect(deriveAgentState("product_hunter", [t({ completedAt: "2000-01-01T00:00:00Z" })])).toBe("idle");
    expect(deriveAgentState("ceo", [t({ status: "waiting_approval" })])).toBe("waiting_approval");
  });
});
