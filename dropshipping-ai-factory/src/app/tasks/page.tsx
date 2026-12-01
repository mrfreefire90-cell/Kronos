"use client";
import { Fragment, useState } from "react";
import { StatusTag, TaskCard } from "@/components/AgentPanel";
import { useFactoryState } from "@/components/useFactoryState";
import { api, usd } from "@/lib/client";

export default function TasksPage() {
  const { state, refresh } = useFactoryState(2000);
  const [open, setOpen] = useState<string | null>(null);
  const [report, setReport] = useState<Record<string, any> | null>(null);
  const pending = state?.tasks.filter((t) => t.status === "waiting_approval" && t.approvalStatus === "pending") ?? [];

  return (
    <main className="mx-auto grid max-w-[1600px] gap-4 p-4 lg:grid-cols-3">
      <section className="space-y-3 lg:col-span-2">
        <h1 className="text-xl font-semibold">Approvals</h1>
        {pending.length === 0 && <p className="text-sm text-slate-500">Nothing waiting for approval.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {pending.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </div>

        <h2 className="pt-2 text-lg font-semibold">All tasks</h2>
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500">
              <tr className="border-b border-factory-line">
                {["ID", "Agent", "Stage", "Status", "Created", "Completed", "Cost", "Approval", ""].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state?.tasks.map((t) => (
                <Fragment key={t.id}>
                  <tr className="cursor-pointer border-b border-factory-line/50 hover:bg-white/5" onClick={() => setOpen(open === t.id ? null : t.id)}>
                    <td className="px-3 py-1.5 font-mono text-slate-400">{t.id.slice(-8)}</td>
                    <td className="px-3 py-1.5">{t.agentId}</td>
                    <td className="px-3 py-1.5">{t.stage}</td>
                    <td className="px-3 py-1.5"><StatusTag status={t.status} /></td>
                    <td className="px-3 py-1.5 text-slate-400">{new Date(t.createdAt).toLocaleTimeString()}</td>
                    <td className="px-3 py-1.5 text-slate-400">{t.completedAt ? new Date(t.completedAt).toLocaleTimeString() : "—"}</td>
                    <td className="px-3 py-1.5">{usd(t.cost)}</td>
                    <td className="px-3 py-1.5">{t.approvalStatus}</td>
                    <td className="px-3 py-1.5">{t.simulated && <span className="tag bg-factory-amber/15 text-factory-amber">sim</span>}</td>
                  </tr>
                  {open === t.id && (
                    <tr>
                      <td colSpan={9} className="p-3"><TaskCard task={t} expanded /></td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Runs</h2>
        {state?.runs.length === 0 && <p className="text-sm text-slate-500">No runs yet. Start one from the Factory.</p>}
        {state?.runs.map((r) => (
          <div key={r.id} className="panel p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium">{r.niche}</span>
              <StatusTag status={r.status} />
            </div>
            <div className="mt-1 text-slate-500">{r.id} · stage {r.stageIndex + 1}/{state.stages.length} {r.simulated && "· simulated"}</div>
            {r.haltReason && <div className="mt-1 text-factory-danger">{r.haltReason}</div>}
            <div className="mt-2 flex gap-2">
              <button className="btn-ghost" onClick={async () => setReport((await api(`/api/pipeline/${r.id}/report`)).report)}>CEO report</button>
              {r.status === "running" && <button className="btn-ghost" onClick={() => api(`/api/pipeline/${r.id}/advance`, { method: "POST" }).then(refresh)}>Advance</button>}
            </div>
          </div>
        ))}
        {report && (
          <div className="panel p-3">
            <div className="mb-1 flex items-center justify-between text-sm font-semibold">CEO report <button className="btn-ghost" onClick={() => setReport(null)}>✕</button></div>
            <pre className="max-h-96 overflow-auto text-[11px] text-slate-300">{JSON.stringify(report, null, 2)}</pre>
          </div>
        )}
      </section>
    </main>
  );
}
