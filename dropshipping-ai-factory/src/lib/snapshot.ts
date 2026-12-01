import { AGENTS } from "./agents/registry";
import { deriveAgentState } from "./agents/ceo";
import { getMode } from "./config";
import { STAGES } from "./pipeline/stages";
import { getStore } from "./store";
import { AGENT_IDS } from "./types";
import { workerStatus } from "./worker";

/** Everything the factory UI needs in one object (served by /api/state and /api/stream). */
export async function buildSnapshot() {
  const store = getStore();
  const [tasks, runs, settings] = await Promise.all([store.listTasks({ limit: 500 }), store.listRuns(20), store.getSettings()]);
  const now = Date.now();
  return {
    mode: getMode(),
    at: new Date(now).toISOString(),
    worker: workerStatus(),
    agents: AGENT_IDS.map((id) => ({ ...AGENTS[id], state: deriveAgentState(id, tasks, now), taskCount: tasks.filter((t) => t.agentId === id).length })),
    runs,
    tasks: tasks.slice(0, 200),
    settings,
    stages: STAGES.map((s) => ({ id: s.id, label: s.label, agentId: s.agentId, approvalKey: s.approvalKey })),
    pendingApprovals: tasks.filter((t) => t.status === "waiting_approval" && t.approvalStatus === "pending").length,
  };
}
