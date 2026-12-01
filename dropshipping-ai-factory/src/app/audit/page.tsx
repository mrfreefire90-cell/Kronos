"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { AuditEntry } from "@/lib/types";

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    const load = () => api<{ entries: AuditEntry[] }>("/api/audit").then((d) => setEntries(d.entries)).catch(() => undefined);
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);
  const shown = entries.filter((e) => !q || JSON.stringify(e).toLowerCase().includes(q.toLowerCase()));
  return (
    <main className="mx-auto max-w-[1400px] space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Audit log</h1>
        <span className="text-xs text-slate-500">Logins, approvals, external actions, settings, credentials, emergency stop. Append-only.</span>
        <input className="input ml-auto max-w-xs" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="panel overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-slate-500">
            <tr className="border-b border-factory-line">
              {["Time", "Actor", "Action", "Target", "Details", "IP"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No entries.</td></tr>
            )}
            {shown.map((e) => (
              <tr key={e.id} className="border-b border-factory-line/50 align-top">
                <td className="whitespace-nowrap px-3 py-1.5 text-slate-400">{new Date(e.at).toLocaleString()}</td>
                <td className="px-3 py-1.5">{e.actor}</td>
                <td className="px-3 py-1.5 font-mono text-factory-neon">{e.action}</td>
                <td className="px-3 py-1.5 font-mono text-slate-400">{e.target ?? "—"}</td>
                <td className="max-w-[480px] px-3 py-1.5"><code className="break-all text-[11px] text-slate-400">{JSON.stringify(e.details).slice(0, 400)}</code></td>
                <td className="px-3 py-1.5 text-slate-500">{e.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
