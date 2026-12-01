// ORDER MANAGER — monitors orders, fulfillment and shipping status.
import { shopifyRecentOrders } from "../integrations/shopify";
import { getStore } from "../store";
import { round2, seededRandom } from "../util";
import type { AgentContext, AgentResult } from "./types";

export interface OrderLike {
  name: string;
  createdAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  total: number;
}

const recent = (orders: OrderLike[]) => [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 25);

export function summarizeOrders(orders: OrderLike[], now = new Date()) {
  const stale = orders.filter(
    (o) => o.fulfillmentStatus.toUpperCase() === "UNFULFILLED" && now.getTime() - new Date(o.createdAt).getTime() > 3 * 86400_000,
  );
  return {
    totalOrders: orders.length,
    revenue: round2(orders.reduce((a, o) => a + o.total, 0)),
    unfulfilled: orders.filter((o) => o.fulfillmentStatus.toUpperCase() === "UNFULFILLED").length,
    fulfilled: orders.filter((o) => o.fulfillmentStatus.toUpperCase() === "FULFILLED").length,
    refunded: orders.filter((o) => o.financialStatus.toUpperCase().includes("REFUND")).length,
    alerts: stale.length ? [`${stale.length} order(s) unfulfilled for more than 3 days.`] : [],
  };
}

export async function runOrderManager(ctx: AgentContext): Promise<AgentResult> {
  if (ctx.mode === "demo") {
    const r = seededRandom(`orders:${ctx.run.id}`);
    const now = Date.now();
    const orders: OrderLike[] = Array.from({ length: 6 + Math.floor(r() * 10) }, (_, i) => ({
      name: `#DEMO-${1001 + i}`,
      createdAt: new Date(now - r() * 5 * 86400_000).toISOString(),
      financialStatus: r() < 0.05 ? "REFUNDED" : "PAID",
      fulfillmentStatus: r() < 0.35 ? "UNFULFILLED" : "FULFILLED",
      total: round2(25 + r() * 20),
    }));
    const summary = summarizeOrders(orders);
    await ctx.log(`Tracked ${summary.totalOrders} simulated orders.`);
    return { output: { ...summary, orders: recent(orders), source: "simulated" }, aiCost: 0, simulated: true };
  }
  const raw = await shopifyRecentOrders(100);
  const orders: OrderLike[] = raw.map((o) => ({
    name: o.name,
    createdAt: o.createdAt,
    financialStatus: o.displayFinancialStatus,
    fulfillmentStatus: o.displayFulfillmentStatus,
    total: Number(o.totalPriceSet.shopMoney.amount),
  }));
  // Persist real daily revenue/orders for the dashboard (never mixed with simulated rows).
  const byDay = new Map<string, { revenue: number; orders: number }>();
  for (const o of orders) {
    const d = o.createdAt.slice(0, 10);
    const cur = byDay.get(d) ?? { revenue: 0, orders: 0 };
    cur.revenue += o.total;
    cur.orders += 1;
    byDay.set(d, cur);
  }
  const existing = await getStore().listDailyMetrics([...byDay.keys()].sort()[0] ?? "9999-12-31");
  await getStore().upsertDailyMetrics(
    [...byDay.entries()].map(([date, v]) => {
      const prev = existing.find((e) => e.date === date && !e.simulated);
      return {
        date,
        revenue: round2(v.revenue),
        orders: v.orders,
        cogs: prev?.cogs ?? 0,
        adSpend: prev?.adSpend ?? 0,
        aiCost: prev?.aiCost ?? 0,
        fees: prev?.fees ?? 0,
        sessions: prev?.sessions ?? 0,
        clicks: prev?.clicks ?? 0,
        impressions: prev?.impressions ?? 0,
        simulated: false,
      };
    }),
  );
  const summary = summarizeOrders(orders);
  for (const a of summary.alerts) await ctx.log(a, "warn");
  return { output: { ...summary, orders: recent(orders), source: "shopify" }, aiCost: 0, simulated: false };
}
