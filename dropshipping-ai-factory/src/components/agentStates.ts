import type { AgentState } from "@/lib/types";

export const STATE_COLORS: Record<AgentState, string> = {
  idle: "#2f8f5b",
  researching: "#4cc9f0",
  processing: "#39ff88",
  waiting_approval: "#ffb547",
  completed: "#a7ff3a",
  error: "#ff4d5e",
};

export const STATE_LABEL: Record<AgentState, string> = {
  idle: "Idle",
  researching: "Researching",
  processing: "Processing",
  waiting_approval: "Waiting for approval",
  completed: "Completed",
  error: "Error",
};

