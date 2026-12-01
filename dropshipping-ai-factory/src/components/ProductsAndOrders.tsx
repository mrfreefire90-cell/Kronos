"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { api, usd } from "@/lib/client";
import { StatusTag } from "./AgentPanel";

interface ProductCard {
  runId: string;
  niche: string;
  name: string;
  category: string;
  price: number | null;
  cost: number | null;
  netProfitPerOrder: number | null;
  netMarginPct: number | null;
  demandSignal: string;
  runStatus: string;
  haltReason: string | null;
  published: boolean;
  campaign: { id: string; dailyBudget: number; paused: boolean } | null;
  lastProposal: { action: string; roas: number | null; cpa: number | null } | null;
  simulated: boolean;
}
interface Order {
  name: string;
  createdAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  total: number;
}
interface OrdersResponse {
  orders: Order[];
  summary: { totalOrders: number; revenue: number; unfulfilled: number; alerts: string[] } | null;
  checkedAt: string | null;
  simulated: boolean;
}

export function ProductsAndOrders({ refreshKey }: { refreshKey?: string }) {
  const [products, setProducts] = useState<ProductCard[]>([]);
  const [orders, setOrders] = useState<OrdersResponse | null>(null);
  useEffect(() => {
    api<{ products: ProductCard[] }>("/api/products").then((d) => setProducts(d.products)).catch(() => undefined);
    api<OrdersResponse>("/api/orders").then(setOrders).catch(() => undefined);
  }, [refreshKey]);

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <div className="panel p-4 lg:col-span-2">
        <h2 className="mb-2 text-sm font-semibold">Products</h2>
        {products.length === 0 && <p className="text-sm text-slate-500">No products yet. Start a run from the Factory.</p>}
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => (
            <div key={p.runId} className="rounded-lg border border-factory-line bg-black/20 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium" title={p.name}>{p.name}</div>
                  <div className="text-[11px] text-slate-500">{p.category} · {p.niche}</div>
                </div>
                <StatusTag status={p.runStatus} />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px]">
                <div className="rounded bg-white/5 p-1">
                  <div className="text-slate-500">Price</div>
                  <div className="font-semibold">{usd(p.price)}</div>
                </div>
                <div className="rounded bg-white/5 p-1">
                  <div className="text-slate-500">Net/order</div>
                  <div className={clsx("font-semibold", (p.netProfitPerOrder ?? 0) > 0 ? "text-factory-neon" : "text-factory-danger")}>{usd(p.netProfitPerOrder)}</div>
                </div>
                <div className="rounded bg-white/5 p-1">
                  <div className="text-slate-500">Margin</div>
                  <div className="font-semibold">{p.netMarginPct === null ? "—" : p.netMarginPct + "%"}</div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
                <span className={clsx("tag", p.published ? "bg-factory-neon/15 text-factory-neon" : "bg-slate-500/20 text-slate-400")}>{p.published ? "published" : "not published"}</span>
                {p.campaign && <span className="tag bg-sky-500/20 text-sky-300">{p.campaign.paused ? "campaign paused" : "campaign " + usd(p.campaign.dailyBudget) + "/day"}</span>}
                {p.lastProposal && <span className="tag bg-purple-500/20 text-purple-300">opt: {p.lastProposal.action}</span>}
                {p.simulated && <span className="tag bg-factory-amber/15 text-factory-amber">simulated</span>}
              </div>
              {p.haltReason && <div className="mt-1 truncate text-[10px] text-factory-danger" title={p.haltReason}>{p.haltReason}</div>}
            </div>
          ))}
        </div>
      </div>
      <div className="panel p-4">
        <h2 className="mb-1 text-sm font-semibold">Recent orders</h2>
        {orders?.summary ? (
          <p className="mb-2 text-[11px] text-slate-500">
            {orders.summary.totalOrders} orders · {usd(orders.summary.revenue)} · {orders.summary.unfulfilled} unfulfilled
            {orders.simulated && <span className="text-factory-amber"> · simulated</span>}
            {orders.checkedAt && <> · checked {new Date(orders.checkedAt).toLocaleTimeString()}</>}
          </p>
        ) : (
          <p className="text-sm text-slate-500">The Order Manager has not checked orders yet.</p>
        )}
        {orders?.summary?.alerts?.map((a) => (
          <div key={a} className="mb-1 text-[11px] text-factory-amber">⚠ {a}</div>
        ))}
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-left text-[11px]">
            <tbody>
              {orders?.orders.map((o) => (
                <tr key={o.name + o.createdAt} className="border-b border-factory-line/50">
                  <td className="py-1 font-mono">{o.name}</td>
                  <td className="py-1 text-slate-400">{new Date(o.createdAt).toLocaleDateString()}</td>
                  <td className="py-1">{usd(o.total)}</td>
                  <td className={clsx("py-1", o.fulfillmentStatus.toUpperCase() === "UNFULFILLED" ? "text-factory-amber" : "text-slate-400")}>{o.fulfillmentStatus.toLowerCase()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
