"use client";
import { useCallback, useEffect, useRef, useState } from "react";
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
  at: string;
  worker: { active: boolean; intervalMs: number; lastTickAt: string | null; lastError: string | null };
  agents: AgentView[];
  runs: PipelineRun[];
  tasks: Task[];
  settings: FinancialSettings;
  stages: { id: string; label: string; agentId: AgentId; approvalKey: string | null }[];
  pendingApprovals: number;
}

/** Realtime factory state over SSE (/api/stream), falling back to polling if SSE is unavailable. */
export function useFactoryState(pollMs = 3000) {
  const [state, setState] = useState<FactoryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  const refresh = useCallback(async () => {
    try {
      setState(await api<FactoryState>("/api/state"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    let poll: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (poll) return;
      refresh();
      poll = setInterval(refresh, pollMs);
    };
    if (typeof EventSource === "undefined") {
      startPolling();
    } else {
      const es = new EventSource("/api/stream");
      esRef.current = es;
      es.onmessage = (ev) => {
        try {
          setState(JSON.parse(ev.data));
          setLive(true);
          setError(null);
          if (poll) {
            clearInterval(poll);
            poll = null;
          }
        } catch {
          /* ignore malformed frame */
        }
      };
      es.onerror = () => {
        setLive(false);
        startPolling(); // EventSource retries by itself; poll meanwhile
      };
    }
    return () => {
      esRef.current?.close();
      if (poll) clearInterval(poll);
    };
  }, [refresh, pollMs]);

  return { state, error, refresh, live };
}
