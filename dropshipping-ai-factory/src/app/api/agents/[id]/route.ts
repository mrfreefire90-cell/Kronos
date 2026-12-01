import { z } from "zod";
import { AGENTS } from "@/lib/agents/registry";
import { deriveAgentState } from "@/lib/agents/ceo";
import { audit } from "@/lib/audit";
import { handleError, json } from "@/lib/http";
import { getStore } from "@/lib/store";
import { AGENT_IDS, type AgentId } from "@/lib/types";

export const dynamic = "force-dynamic";

const ConfigSchema = z.object({ enabled: z.boolean(), model: z.string().max(80).optional(), notes: z.string().max(1000).optional() });

function parseId(id: string): AgentId {
  if (!(AGENT_IDS as readonly string[]).includes(id)) throw new Error(`Agent ${id} not found`);
  return id as AgentId;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = parseId((await params).id);
    const store = getStore();
    const [tasks, logs, config] = await Promise.all([store.listTasks({ agentId: id, limit: 50 }), store.listLogs({ agentId: id, limit: 100 }), store.getAgentConfig(id)]);
    return json({ agent: { ...AGENTS[id], state: deriveAgentState(id, await store.listTasks({ limit: 500 })) }, tasks, logs, config });
  } catch (e) {
    return handleError(e);
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = parseId((await params).id);
    const cfg = ConfigSchema.parse(await req.json());
    const saved = await getStore().saveAgentConfig(id, cfg);
    await audit("agent.config", id, cfg);
    return json({ config: saved });
  } catch (e) {
    return handleError(e);
  }
}
