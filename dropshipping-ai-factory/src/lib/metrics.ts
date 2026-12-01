import type { DailyMetric } from "./types";
import { round2 } from "./util";

export interface MetricPoint {
  label: string;
  revenue: number;
  netProfit: number;
  adSpend: number;
  orders: number;
  roas: number | null;
  cpa: number | null;
  conversionRate: number;
  aiCost: number;
}

const weekKey = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
};

export function summarizeMetrics(days: DailyMetric[]): MetricPoint {
  const sum = (k: keyof DailyMetric) => days.reduce((a, d) => a + Number(d[k]), 0);
  const revenue = sum("revenue");
  const adSpend = sum("adSpend");
  const orders = sum("orders");
  const sessions = sum("sessions");
  const aiCost = sum("aiCost");
  const netProfit = revenue - sum("cogs") - adSpend - sum("fees") - aiCost;
  return {
    label: "total",
    revenue: round2(revenue),
    netProfit: round2(netProfit),
    adSpend: round2(adSpend),
    orders,
    roas: adSpend > 0 ? round2(revenue / adSpend) : null,
    cpa: orders > 0 ? round2(adSpend / orders) : null,
    conversionRate: sessions > 0 ? round2((orders / sessions) * 100) : 0,
    aiCost: round2(aiCost),
  };
}

export function aggregateMetrics(days: DailyMetric[], range: "daily" | "weekly" | "monthly"): MetricPoint[] {
  const slice = range === "daily" ? days.slice(-30) : days;
  const groups = new Map<string, DailyMetric[]>();
  for (const d of slice) {
    const key = range === "daily" ? d.date : range === "weekly" ? weekKey(d.date) : d.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, g]) => ({ ...summarizeMetrics(g), label }));
}
