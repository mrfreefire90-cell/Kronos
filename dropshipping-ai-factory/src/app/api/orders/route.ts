import { getMode } from "@/lib/config";
import { handleError, json } from "@/lib/http";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Latest orders as last seen by the Order Manager agent. */
export async function GET() {
  try {
    const demo = getMode() === "demo";
    const t = (await getStore().listTasks({ agentId: "order_manager", limit: 50 })).find((x) => x.status === "completed" && x.simulated === demo);
    const o = (t?.output ?? null) as any;
    return json({
      simulated: demo,
      checkedAt: t?.completedAt ?? null,
      source: o?.source ?? null,
      summary: o ? { totalOrders: o.totalOrders, revenue: o.revenue, unfulfilled: o.unfulfilled, fulfilled: o.fulfilled, refunded: o.refunded, alerts: o.alerts } : null,
      orders: o?.orders ?? [],
    });
  } catch (e) {
    return handleError(e);
  }
}
