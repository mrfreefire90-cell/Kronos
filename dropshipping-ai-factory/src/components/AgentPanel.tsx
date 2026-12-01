"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { api, usd } from "@/lib/client";
import type { AgentConfig, AgentId, LogEntry, Task } from "@/lib/types";
import { STATE_COLORS, STATE_LABEL } from "./agentStates";
import { ApprovalButtons } from "./ApprovalButtons";
import type { AgentView } from "./useFactoryState";

const TABS = ["Tasks", "Results", "Configuration", "History", "Logs"] as const;

export function AgentPanel({ agentId, onClose }: { agentId: AgentId | null; onClose: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Tasks");
  const [data, setData] = useState<{ agent: AgentView; tasks: Task[]; logs: LogEntry[]; config: AgentConfig } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!agentId) return;
    let alive = true;
    const load = () => api(`/api/agents/${agentId}`).then((d) => alive && setData(d)).catch(() => undefined);
    load();
    const t = setInterval(load, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [agentId]);

  useEffect(() => setTab("Tasks"), [agentId]);

  const agent = data?.agent.id === agentId ? data?.agent : null;
  const active = data?.tasks.filter((t) => ["running", "queued", "waiting_approval"].includes(t.status)) ?? [];
  const latestDone = data?.tasks.find((t) => t.status === "completed");

  return (
    <AnimatePresence>
      {agentId && (
        <motion.aside
          key="panel"
          initial={{ x: 480, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 480, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
          className="panel absolute right-3 top-3 bottom-3 z-30 flex w-[440px] max-w-[calc(100vw-24px)] flex-col overflow-hidden"
        >
          <div className="flex items-start justify-between border-b border-factory-line p-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-500">{agent?.role ?? "Agent"}</div>
              <h2 className="text-lg font-semibold">{agent?.name ?? "…"}</h2>
              {agent && (
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLORS[agent.state] }} />
                  <span style={{ color: STATE_COLORS[agent.state] }}>{STATE_LABEL[agent.state]}</span>
                  <span className="text-slate-500">· uses {agent.uses.join(", ")}</span>
                </div>
              )}
              <p className="mt-2 text-xs text-slate-400">{agent?.description}</p>
            </div>
            <button className="btn-ghost" onClick={onClose} aria-label="Close panel">✕</button>
          </div>
          <div className="flex gap-1 border-b border-factory-line px-2 pt-2">
            {TABS.map((t) => (
              <button key={t} onClick={() => setTab(t)} className={clsx("rounded-t-md px-2.5 py-1.5 text-xs", tab === t ? "bg-factory-neon/15 text-factory-neon" : "text-slate-400 hover:text-slate-200")}>
                {t}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4 text-sm">
            {!data && <p className="text-slate-500">Loading…</p>}
            {data && tab === "Tasks" && (
              <div className="space-y-2">
                {active.length === 0 && <p className="text-slate-500">No active tasks.</p>}
                {active.map((t) => (
                  <TaskCard key={t.id} task={t} />
                ))}
              </div>
            )}
            {data && tab === "Results" && (latestDone ? <TaskCard task={latestDone} expanded /> : <p className="text-slate-500">No results yet.</p>)}
            {data && tab === "Configuration" && (
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  setSaving(true);
                  await api(`/api/agents/${agentId}`, { method: "PUT", body: { enabled: f.get("enabled") === "on", model: String(f.get("model") || "") || undefined, notes: String(f.get("notes") || "") || undefined } }).catch(() => undefined);
                  setSaving(false);
                }}
              >
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="enabled" defaultChecked={data.config.enabled} /> Enabled
                </label>
                <div>
                  <label className="label">Model override (optional)</label>
                  <input className="input" name="model" defaultValue={data.config.model ?? ""} placeholder="uses server default" />
                </div>
                <div>
                  <label className="label">Notes / instructions</label>
                  <textarea className="input h-24" name="notes" defaultValue={data.config.notes ?? ""} />
                </div>
                <p className="text-xs text-slate-500">API keys are configured server-side via environment variables and are never shown here.</p>
                <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
              </form>
            )}
            {data && tab === "History" && (
              <ul className="space-y-1.5">
                {data.tasks.length === 0 && <p className="text-slate-500">No history.</p>}
                {data.tasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between rounded-md border border-factory-line px-2 py-1.5 text-xs">
                    <span className="font-mono text-slate-400">{t.stage}</span>
                    <StatusTag status={t.status} />
                    <span className="text-slate-500">{new Date(t.createdAt).toLocaleTimeString()}</span>
                    <span className="text-slate-400">{usd(t.cost)}</span>
                    {t.simulated && <span className="tag bg-factory-amber/15 text-factory-amber">sim</span>}
                  </li>
                ))}
              </ul>
            )}
            {data && tab === "Logs" && (
              <ul className="space-y-1 font-mono text-[11px]">
                {data.logs.length === 0 && <p className="text-slate-500">No logs.</p>}
                {data.logs.map((l) => (
                  <li key={l.id} className={clsx(l.level === "error" ? "text-factory-danger" : l.level === "warn" ? "text-factory-amber" : "text-slate-300")}>
                    <span className="text-slate-600">{new Date(l.at).toLocaleTimeString()} </span>
                    {l.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export function StatusTag({ status }: { status: string }) {
  const color: Record<string, string> = {
    running: "bg-sky-500/20 text-sky-300",
    queued: "bg-slate-500/20 text-slate-300",
    waiting_approval: "bg-factory-amber/20 text-factory-amber",
    completed: "bg-factory-neon/15 text-factory-neon",
    failed: "bg-factory-danger/20 text-factory-danger",
    blocked: "bg-factory-danger/20 text-factory-danger",
    rejected: "bg-slate-500/20 text-slate-400",
    halted: "bg-factory-danger/20 text-factory-danger",
  };
  return <span className={clsx("tag", color[status] ?? "bg-slate-500/20")}>{status.replace("_", " ")}</span>;
}

export function TaskCard({ task, expanded = false }: { task: Task; expanded?: boolean }) {
  return (
    <div className="rounded-lg border border-factory-line bg-black/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-slate-300">{task.stage}</span>
        <div className="flex gap-1">
          {task.simulated && <span className="tag bg-factory-amber/15 text-factory-amber">simulated</span>}
          <StatusTag status={task.status} />
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
        <dt>ID</dt><dd className="truncate font-mono">{task.id}</dd>
        <dt>Created</dt><dd>{new Date(task.createdAt).toLocaleString()}</dd>
        <dt>Completed</dt><dd>{task.completedAt ? new Date(task.completedAt).toLocaleString() : "—"}</dd>
        <dt>AI cost</dt><dd>{usd(task.cost)}</dd>
        <dt>Approval</dt><dd>{task.approvalStatus}{task.approvalKey ? ` (${task.approvalKey})` : ""}</dd>
      </dl>
      {task.errorLogs.length > 0 && <pre className="mt-2 whitespace-pre-wrap rounded bg-factory-danger/10 p-2 text-[11px] text-factory-danger">{task.errorLogs.join("\n")}</pre>}
      {task.status === "waiting_approval" && <ApprovalButtons task={task} />}
      {(expanded || task.status === "waiting_approval") && task.output && (
        <pre className="mt-2 max-h-80 overflow-auto rounded bg-black/50 p-2 text-[11px] text-slate-300">{JSON.stringify(task.output, null, 2)}</pre>
      )}
    </div>
  );
}
