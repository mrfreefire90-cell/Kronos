"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { BarChart, LineChart } from "@/components/Charts";
import { ProductsAndOrders } from "@/components/ProductsAndOrders";
import { STATE_COLORS, STATE_LABEL } from "@/components/agentStates";
import { useFactoryState } from "@/components/useFactoryState";
import { api, usd } from "@/lib/client";
import type { MetricPoint } from "@/lib/metrics";

interface MetricsResponse {
  mode: "demo" | "live";
  simulated: boolean;
  series: MetricPoint[];
  summary: MetricPoint;
  activeProducts: number;
  activeCampaigns: number;
  aiUsageCost: number;
  hasData: boolean;
}

export default function DashboardPage() {
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("daily");
  const [m, setM] = useState<MetricsResponse | null>(null);
  const { state } = useFactoryState();

  useEffect(() => {
    api<MetricsResponse>(`/api/metrics?range=${range}`).then(setM).catch(() => undefined);
  }, [range]);

  const s = m?.summary;
  const kpis = s
    ? [
        { label: "Revenue (30d)", value: usd(s.revenue) },
        { label: "Net profit (30d)", value: usd(s.netProfit), tone: s.netProfit >= 0 ? "good" : "bad" },
        { label: "Orders", value: s.orders.toLocaleString() },
        { label: "Ad spend", value: usd(s.adSpend) },
        { label: "ROAS", value: s.roas === null ? "—" : `${s.roas}x` },
        { label: "CPA", value: usd(s.cpa) },
        { label: "Conversion rate", value: `${s.conversionRate}%` },
        { label: "Active products", value: String(m!.activeProducts) },
        { label: "Active campaigns", value: String(m!.activeCampaigns) },
        { label: "AI usage cost (agents)", value: usd(m!.aiUsageCost) },
      ]
    : [];

  return (
    <main className="mx-auto max-w-[1600px] space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        {m?.simulated && <span className="tag bg-factory-amber/20 text-factory-amber">Simulated data — not real revenue</span>}
        {m && !m.simulated && !m.hasData && <span className="tag bg-slate-500/20 text-slate-300">No real data yet — run the Order Manager with Shopify connected</span>}
        <div className="ml-auto flex gap-1">
          {(["daily", "weekly", "monthly"] as const).map((r) => (
            <button key={r} onClick={() => setRange(r)} className={clsx("btn", range === r ? "bg-factory-neon/15 text-factory-neon" : "btn-ghost")}>{r}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="panel p-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-500">{k.label}</div>
            <div className={clsx("mt-1 text-xl font-semibold", k.tone === "good" && "text-factory-neon", k.tone === "bad" && "text-factory-danger")}>{k.value}</div>
            {m?.simulated && <div className="text-[10px] text-factory-amber/80">simulated</div>}
          </div>
        ))}
      </div>

      <ProductsAndOrders refreshKey={String(state?.tasks.filter((t) => t.status === "completed").length ?? 0) + ":" + String(state?.runs.length ?? 0)} />

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="panel p-4">
          <h2 className="mb-2 text-sm font-semibold">Revenue · Net profit · Ad spend ({range})</h2>
          <LineChart data={m?.series ?? []} series={[{ key: "revenue", label: "Revenue", color: "#39ff88" }, { key: "netProfit", label: "Net profit", color: "#4cc9f0" }, { key: "adSpend", label: "Ad spend", color: "#f72585" }]} />
        </div>
        <div className="panel p-4">
          <h2 className="mb-2 text-sm font-semibold">Orders ({range})</h2>
          <BarChart data={m?.series ?? []} k="orders" color="#ffb547" />
          <h2 className="mb-2 mt-4 text-sm font-semibold">ROAS · CPA</h2>
          <LineChart height={160} data={m?.series ?? []} series={[{ key: "roas", label: "ROAS", color: "#a7ff3a" }, { key: "cpa", label: "CPA", color: "#ff4d5e" }]} format={(n) => n.toFixed(1)} />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="panel p-4 lg:col-span-2">
          <h2 className="mb-2 text-sm font-semibold">Agent status</h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            {state?.agents.map((a) => (
              <div key={a.id} className="rounded-lg border border-factory-line p-2">
                <div className="text-xs font-medium">{a.name}</div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px]" style={{ color: STATE_COLORS[a.state] }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: STATE_COLORS[a.state] }} /> {STATE_LABEL[a.state]}
                </div>
                <div className="text-[10px] text-slate-500">{a.taskCount} tasks</div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel p-4">
          <h2 className="mb-2 text-sm font-semibold">AI usage costs ({range})</h2>
          <BarChart data={m?.series ?? []} k="aiCost" color="#7209b7" height={140} />
          <p className="mt-2 text-[11px] text-slate-500">Agent token costs are estimated from provider usage × configured per-token prices.</p>
        </div>
      </div>
    </main>
  );
}
