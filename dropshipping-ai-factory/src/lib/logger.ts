import { getStore } from "./store";
import type { AgentId, LogLevel } from "./types";
import { newId, nowIso } from "./util";

export async function log(agentId: AgentId, message: string, level: LogLevel = "info", taskId: string | null = null) {
  await getStore().addLog({ id: newId("log"), at: nowIso(), agentId, taskId, level, message });
}
