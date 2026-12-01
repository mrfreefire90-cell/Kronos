"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { AgentId, AgentState, AppMode, FinancialSettings, PipelineRun, Task } from "@/lib/types";

export interface AgentView {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  color: string;
  uses: string[];
  state: AgentState;
  taskCount: number;
}
export interface FactoryState {
  mode: AppMode;
  agents: AgentView[];
  runs: PipelineRun[];
  tasks: Task[];
  settings: FinancialSettings;
  stages: { id: string; label: string; agentId: AgentId; approvalKey: string | null }[];
  pendingApprovals: number;
}

export function useFactoryState(intervalMs = 1200) {
  const [state, setState] = useState<FactoryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setState(await api<FactoryState>("/api/state"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, intervalMs);
    return () => clearInterval(t);
  }, [refresh, intervalMs]);
  return { state, error, refresh };
}
