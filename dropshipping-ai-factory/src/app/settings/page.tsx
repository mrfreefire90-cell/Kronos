"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { CredentialsPanel } from "@/components/CredentialsPanel";
import { EmergencyButton } from "@/components/EmergencyButton";
import { api } from "@/lib/client";
import type { FinancialSettings } from "@/lib/types";

interface Provider {
  id: string;
  name: string;
  env: string[];
  docs: string;
  configured: boolean;
}

const NUM_FIELDS: Array<[keyof FinancialSettings, string, string]> = [
  ["dailyBudgetMax", "Max daily ad budget (USD)", "Total across all campaigns"],
  ["campaignBudgetMax", "Max budget per campaign (USD/day)", ""],
  ["maxCpa", "Max CPA (USD)", "Optimizer pauses/cuts above this"],
  ["minMarginPct", "Minimum net margin (%)", "Products below this are blocked"],
  ["targetRoas", "Target ROAS", "Optimizer scales above 1.2× target"],
  ["aiSpendLimit", "AI spend limit (USD/day)", "Agents stop calling AI above this"],
];

const APPROVALS: Array<[keyof FinancialSettings["requireApproval"], string]> = [
  ["reviewLaunch", "Launch review (CEO package)"],
  ["publishProduct", "Publishing products to Shopify"],
  ["launchCampaign", "Creating Meta campaigns (spends money)"],
  ["applyOptimization", "Applying ad optimizations"],
];

export default function SettingsPage() {
  const [s, setS] = useState<FinancialSettings | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [tests, setTests] = useState<Record<string, { ok: boolean; detail: string } | "loading">>({});
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    api<{ settings: FinancialSettings }>("/api/settings").then((d) => setS(d.settings));
    api<{ providers: Provider[] }>("/api/connections").then((d) => setProviders(d.providers));
  };
  useEffect(load, []);

  const save = async () => {
    if (!s) return;
    setMsg(null);
    try {
      const d = await api<{ settings: FinancialSettings }>("/api/settings", { method: "PUT", body: s });
      setS(d.settings);
      setMsg("Saved.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  };

  const test = async (id: string) => {
    setTests((t) => ({ ...t, [id]: "loading" }));
    const r = await api<{ ok: boolean; detail: string }>("/api/connections/test", { method: "POST", body: { provider: id } }).catch((e) => ({ ok: false, detail: (e as Error).message }));
    setTests((t) => ({ ...t, [id]: r }));
  };

  return (
    <main className="mx-auto grid max-w-[1400px] gap-4 p-4 lg:grid-cols-2">
      <section className="panel space-y-4 p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">Financial controls</h1>
          {s && <EmergencyButton active={s.emergencyStop} onChange={load} />}
        </div>
        {s && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {NUM_FIELDS.map(([k, label, hint]) => (
                <div key={k}>
                  <label className="label">{label}</label>
                  <input className="input" type="number" step="0.01" min={0} value={String(s[k])} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} />
                  {hint && <div className="mt-0.5 text-[10px] text-slate-500">{hint}</div>}
                </div>
              ))}
            </div>
            <div>
              <div className="label">Require human approval for</div>
              {APPROVALS.map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 py-0.5 text-sm">
                  <input type="checkbox" checked={s.requireApproval[k]} onChange={(e) => setS({ ...s, requireApproval: { ...s.requireApproval, [k]: e.target.checked } })} />
                  {label}
                </label>
              ))}
              <p className="mt-1 text-[11px] text-slate-500">Budget, margin and AI-spend limits are always enforced, even when an approval is disabled.</p>
            </div>
            <div>
              <label className="label">Status for new Meta campaigns</label>
              <select className="input" value={s.campaignLaunchStatus} onChange={(e) => setS({ ...s, campaignLaunchStatus: e.target.value as "PAUSED" | "ACTIVE" })}>
                <option value="PAUSED">PAUSED (recommended — activate manually in Ads Manager)</option>
                <option value="ACTIVE">ACTIVE (starts spending immediately)</option>
              </select>
            </div>
            <div className="flex items-center gap-3">
              <button className="btn-primary" onClick={save}>Save controls</button>
              {msg && <span className="text-xs text-slate-400">{msg}</span>}
            </div>
          </>
        )}
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="text-lg font-semibold">Connections</h2>
        <p className="text-xs text-slate-400">
          Credentials come from server environment variables (highest priority) or from the encrypted vault (AES-256-GCM) when entered here. Values are write-only: this page never receives or displays them.
        </p>
        {providers.map((p) => {
          const t = tests[p.id];
          return (
            <div key={p.id} className="rounded-lg border border-factory-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium">{p.name}</div>
                  <div className="break-all font-mono text-[10px] text-slate-500">{p.env.join(" · ")}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={clsx("tag", p.configured ? "bg-factory-neon/15 text-factory-neon" : "bg-slate-500/20 text-slate-400")}>{p.configured ? "configured" : "not configured"}</span>
                  <button className="btn-ghost" onClick={() => test(p.id)} disabled={t === "loading"}>{t === "loading" ? "Testing…" : "Test"}</button>
                </div>
              </div>
              {t && t !== "loading" && <div className={clsx("mt-2 text-xs", t.ok ? "text-factory-neon" : "text-factory-danger")}>{t.ok ? "✓" : "✕"} {t.detail}</div>}
              <a href={p.docs} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-slate-500 underline">Docs</a>
              {p.id !== "supabase" && <CredentialsPanel provider={p.id} onSaved={load} />}
            </div>
          );
        })}
      </section>
    </main>
  );
}
