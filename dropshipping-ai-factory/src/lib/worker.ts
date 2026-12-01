// Task-queue worker. Runs inside the Node server process (started from instrumentation.ts)
// and advances every running pipeline run one stage per tick. Leases in the store
// (claimRun) make it safe to run several app instances at once.
// Approvals are never granted here: a run waiting for approval simply stays waiting.
import { getMode } from "./config";
import { advanceRun } from "./pipeline/engine";
import { getStore } from "./store";

interface WorkerState {
  running: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  lastTickAt: string | null;
  lastError: string | null;
  ticks: number;
  advanced: number;
  busy: boolean;
}
const g = globalThis as unknown as { __factoryWorker?: WorkerState };
const state = (): WorkerState => (g.__factoryWorker ??= { running: false, timer: null, lastTickAt: null, lastError: null, ticks: 0, advanced: 0, busy: false });

export function workerEnabled() {
  return process.env.WORKER_ENABLED !== "false";
}

export function workerIntervalMs() {
  const v = Number(process.env.WORKER_INTERVAL_MS);
  return Number.isFinite(v) && v >= 250 ? v : getMode() === "demo" ? 800 : 5000;
}

/** One pass over the queue. Exported for tests and for the n8n "advance_all" command. */
export async function tick(): Promise<number> {
  const s = state();
  if (s.busy) return 0;
  s.busy = true;
  let advanced = 0;
  try {
    const store = getStore();
    if ((await store.getSettings()).emergencyStop) return 0;
    const runs = (await store.listRuns(100)).filter((r) => r.status === "running");
    for (const r of runs) {
      const res = await advanceRun(r.id);
      if (res.task) advanced++;
    }
    s.lastError = null;
  } catch (e) {
    s.lastError = (e as Error).message;
    console.error("[worker]", e);
  } finally {
    s.ticks++;
    s.advanced += advanced;
    s.lastTickAt = new Date().toISOString();
    s.busy = false;
  }
  return advanced;
}

export function startWorker() {
  const s = state();
  if (s.running || !workerEnabled()) return;
  s.running = true;
  const loop = async () => {
    await tick();
    if (s.running) s.timer = setTimeout(loop, workerIntervalMs());
  };
  s.timer = setTimeout(loop, 1000);
  console.log(`[worker] started (interval ${workerIntervalMs()}ms)`);
}

export function stopWorker() {
  const s = state();
  s.running = false;
  if (s.timer) clearTimeout(s.timer);
}

export function workerStatus() {
  const s = state();
  return { active: s.running, intervalMs: workerIntervalMs(), lastTickAt: s.lastTickAt, lastError: s.lastError, ticks: s.ticks, advanced: s.advanced };
}
