import { getMode } from "@/lib/config";
import { demoDailyMetrics } from "@/lib/demo/data";
import { handleError, json } from "@/lib/http";
import { aggregateMetrics, summarizeMetrics } from "@/lib/metrics";
import { getStore } from "@/lib/store";
import { isoDate } from "@/lib/util";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const range = (new URL(req.url).searchParams.get("range") ?? "daily") as "daily" | "weekly" | "monthly";
    const mode = getMode();
    const store = getStore();
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 120);
    // Demo shows simulated rows only; live shows real rows only. They are never mixed.
    const days = mode === "demo" ? demoDailyMetrics(120) : (await store.listDailyMetrics(isoDate(since))).filter((d) => !d.simulated);
    const tasks = await store.listTasks({ limit: 2000 });
    const runs = await store.listRuns(500);
    const relevant = tasks.filter((t) => t.simulated === (mode === "demo"));
    const activeProducts = relevant.filter((t) => t.stage === "publish_product" && t.status === "completed").length;
    const optimizerPaused = new Set(
      relevant.filter((t) => t.stage === "optimization" && (t.output as any)?.applied && (t.output as any)?.proposal?.action === "pause").map((t) => t.runId),
    );
    const activeCampaigns = relevant.filter(
      (t) => t.stage === "launch_campaign" && t.status === "completed" && !(t.output as any)?.paused && !optimizerPaused.has(t.runId),
    ).length;
    return json({
      mode,
      simulated: mode === "demo",
      range,
      series: aggregateMetrics(days, range),
      summary: summarizeMetrics(days.slice(-30)),
      activeProducts,
      activeCampaigns,
      aiUsageCost: relevant.reduce((a, t) => a + t.cost, 0),
      runs: runs.filter((r) => r.simulated === (mode === "demo")).length,
      hasData: days.length > 0,
    });
  } catch (e) {
    return handleError(e);
  }
}
