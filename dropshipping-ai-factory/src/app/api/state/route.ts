import { AGENTS } from "@/lib/agents/registry";
import { deriveAgentState } from "@/lib/agents/ceo";
import { getMode } from "@/lib/config";
import { handleError, json } from "@/lib/http";
import { STAGES } from "@/lib/pipeline/stages";
import { getStore } from "@/lib/store";
import { AGENT_IDS } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Snapshot for the factory UI: agents + derived robot states, runs, tasks, settings. */
export async function GET() {
  try {
    const store = getStore();
    const [tasks, runs, settings] = await Promise.all([store.listTasks({ limit: 500 }), store.listRuns(20), store.getSettings()]);
    const now = Date.now();
    const agents = AGENT_IDS.map((id) => ({
      ...AGENTS[id],
      state: deriveAgentState(id, tasks, now),
      taskCount: tasks.filter((t) => t.agentId === id).length,
    }));
    return json({
      mode: getMode(),
      agents,
      runs,
      tasks: tasks.slice(0, 200),
      settings,
      stages: STAGES.map((s) => ({ id: s.id, label: s.label, agentId: s.agentId, approvalKey: s.approvalKey })),
      pendingApprovals: tasks.filter((t) => t.status === "waiting_approval" && t.approvalStatus === "pending").length,
    });
  } catch (e) {
    return handleError(e);
  }
}
