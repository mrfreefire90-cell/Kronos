"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AgentPanel, StatusTag } from "@/components/AgentPanel";
import { ApprovalButtons } from "@/components/ApprovalButtons";
import { EmergencyButton } from "@/components/EmergencyButton";
import { useFactoryState } from "@/components/useFactoryState";
import { api } from "@/lib/client";
import type { AgentId } from "@/lib/types";

const FactoryScene = dynamic(() => import("@/components/factory/FactoryScene"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center font-mono text-sm text-slate-500">Booting factory…</div>,
});

export default function FactoryPage() {
  const { state, error, refresh, live } = useFactoryState();
  const [selected, setSelected] = useState<AgentId | null>(null);
  const [niche, setNiche] = useState("pet accessories");
  const [cost, setCost] = useState("");
  const [price, setPrice] = useState("");
  const [autoRun, setAutoRun] = useState(true);
  const [startErr, setStartErr] = useState<string | null>(null);
  const advancing = useRef(false);
  const [hudOpen, setHudOpen] = useState(true);

  const run = state?.runs[0];
  const runTasks = state?.tasks.filter((t) => t.runId === run?.id) ?? [];
  const pending = state?.tasks.filter((t) => t.status === "waiting_approval" && t.approvalStatus === "pending") ?? [];
  const busy = !!state?.agents.some((a) => a.state === "researching" || a.state === "processing");

  const workerActive = !!state?.worker.active;
  // Fallback only: when the server task-queue worker is disabled, the browser advances the run.
  useEffect(() => {
    if (workerActive || !autoRun || !run || run.status !== "running" || state?.settings.emergencyStop || advancing.current) return;
    advancing.current = true;
    api(`/api/pipeline/${run.id}/advance`, { method: "POST" })
      .catch(() => undefined)
      .finally(() => {
        advancing.current = false;
        refresh();
      });
  }, [workerActive, autoRun, run, state, refresh]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setStartErr(null);
    try {
      await api("/api/pipeline", {
        method: "POST",
        body: { niche, targetCountry: "US", ...(cost ? { productCost: Number(cost) } : {}), ...(price ? { sellingPrice: Number(price) } : {}) },
      });
      refresh();
    } catch (err) {
      setStartErr((err as Error).message);
    }
  };

  return (
    <main className="relative h-[calc(100dvh-74px)] min-h-[520px] w-full overflow-hidden max-md:h-[calc(100dvh-108px)]">
      <div className="absolute inset-0">
        {state && <FactoryScene agents={state.agents} selected={selected} onSelect={setSelected} busy={busy} />}
      </div>

      {/* HUD */}
      <section className={clsx("panel absolute left-3 top-3 z-20 w-[360px] max-w-[calc(100vw-24px)] space-y-3 overflow-y-auto p-4", "max-h-[calc(100%-24px)] max-sm:top-14 max-sm:max-h-[calc(100%-68px)]", hudOpen ? "" : "max-sm:hidden")}>
        <div className="flex items-center justify-between">
          <h1 className="font-mono text-sm font-bold tracking-widest text-factory-neon">CONTROL ROOM</h1>
          {state && <EmergencyButton active={state.settings.emergencyStop} onChange={refresh} />}
        </div>
        {state?.settings.emergencyStop && <div className="rounded-md bg-factory-danger/15 p-2 text-xs text-factory-danger">Emergency stop active — all agents frozen.</div>}
        {error && <div className="text-xs text-factory-danger">API error: {error}</div>}

        <form onSubmit={start} className="space-y-2">
          <label className="label">New product run — niche</label>
          <input className="input" value={niche} onChange={(e) => setNiche(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <input className="input" placeholder="Product cost $ (optional)" value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
            <input className="input" placeholder="Sell price $ (optional)" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
          </div>
          <div className="flex items-center justify-between">
            {workerActive ? (
              <span className="text-[11px] text-slate-400">
                <span className="text-factory-neon">●</span> Queue worker · <span className={live ? "text-factory-neon" : "text-factory-amber"}>{live ? "realtime" : "polling"}</span>
              </span>
            ) : (
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <input type="checkbox" checked={autoRun} onChange={(e) => setAutoRun(e.target.checked)} /> Auto-advance (no worker)
              </label>
            )}
            <button className="btn-primary" disabled={!state || state.settings.emergencyStop}>▶ Start run</button>
          </div>
          {startErr && <div className="text-xs text-factory-danger">{startErr}</div>}
        </form>

        {run && (
          <div className="space-y-2 border-t border-factory-line pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate text-slate-300">Run · {run.niche}</span>
              <StatusTag status={run.status} />
            </div>
            <ol className="grid grid-cols-1 gap-1">
              {state!.stages.map((s, i) => {
                const t = runTasks.find((x) => x.stage === s.id);
                const st = t?.status ?? (i === run.stageIndex && run.status === "running" ? "queued" : "pending");
                return (
                  <li key={s.id} className={clsx("flex items-center justify-between rounded px-2 py-0.5 text-[11px]", i === run.stageIndex && "bg-white/5")}>
                    <span className="text-slate-400">{i + 1}. {s.label}{s.approvalKey ? " 🔒" : ""}</span>
                    {st === "pending" ? <span className="text-slate-600">—</span> : <StatusTag status={st} />}
                  </li>
                );
              })}
            </ol>
            {run.haltReason && <div className="rounded bg-factory-danger/10 p-2 text-[11px] text-factory-danger">{run.haltReason}</div>}
            {!workerActive && !autoRun && run.status === "running" && (
              <button className="btn-ghost w-full" onClick={() => api(`/api/pipeline/${run.id}/advance`, { method: "POST" }).then(refresh)}>Advance one stage</button>
            )}
          </div>
        )}
      </section>

      {pending.length > 0 && (
        <section className="panel absolute bottom-3 left-3 z-20 w-[360px] max-w-[calc(100vw-24px)] p-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-factory-amber">Waiting for your approval ({pending.length})</h2>
          {pending.slice(0, 2).map((t) => (
            <div key={t.id} className="mt-2 text-xs">
              <div className="font-mono text-slate-300">{t.stage} · {t.agentId}</div>
              <ApprovalSummary output={t.output} />
              <ApprovalButtons task={t} onDone={refresh} />
            </div>
          ))}
        </section>
      )}

      <button className="btn-ghost absolute right-3 top-3 z-20 bg-factory-panel sm:hidden" onClick={() => setHudOpen((o) => !o)}>{hudOpen ? "Hide controls" : "Controls"}</button>
      <div className="pointer-events-none absolute bottom-3 right-3 max-sm:hidden z-10 font-mono text-[10px] text-slate-600">Click a robot to inspect it · drag to orbit</div>
      <AgentPanel agentId={selected} onClose={() => setSelected(null)} />
    </main>
  );
}

function ApprovalSummary({ output }: { output: Record<string, any> | null }) {
  if (!output) return null;
  const r = output.review;
  if (r) return <div className="mt-1 text-slate-400">{r.product} · ${r.price} · net margin {r.netMarginPct}% · data confidence: {r.dataConfidence.research}</div>;
  if (output.plan) return <div className="mt-1 text-slate-400">{output.plan.name} · ${output.plan.dailyBudgetUsd}/day · status on launch: {output.launchStatus}</div>;
  if (output.draft) return <div className="mt-1 text-slate-400">Publish “{output.draft.title}” at ${output.draft.priceUsd}</div>;
  if (output.proposal) return <div className="mt-1 text-slate-400">{output.proposal.action}: {output.proposal.reason}</div>;
  return null;
}
