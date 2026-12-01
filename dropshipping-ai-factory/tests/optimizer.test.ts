import { describe, expect, it } from "vitest";
import { computeAdKpis, proposeOptimization } from "@/lib/agents/ads-optimizer";
import { DEFAULT_SETTINGS } from "@/lib/store/types";

const s = { ...DEFAULT_SETTINGS, maxCpa: 20, targetRoas: 2, campaignBudgetMax: 30, dailyBudgetMax: 50 };
const m = (o: Partial<Parameters<typeof proposeOptimization>[0]>) => ({ campaignId: "c1", spend: 100, impressions: 10000, clicks: 200, purchases: 5, purchaseValue: 250, dailyBudget: 20, ...o });

describe("Ads Optimizer", () => {
  it("computes KPIs", () => {
    const k = computeAdKpis(m({}));
    expect(k).toEqual({ ctr: 2, cpm: 10, cpa: 20, roas: 2.5, conversionRate: 2.5 });
  });
  it("holds with too little data", () => expect(proposeOptimization(m({ spend: 5 }), s).action).toBe("hold"));
  it("pauses with no purchases after 2x max CPA", () => expect(proposeOptimization(m({ purchases: 0, purchaseValue: 0, spend: 45 }), s).action).toBe("pause"));
  it("pauses when CPA is far above max", () => expect(proposeOptimization(m({ purchases: 3 }), s).action).toBe("pause"));
  it("decreases budget when CPA moderately above max", () => {
    const p = proposeOptimization(m({ purchases: 4, purchaseValue: 300 }), s);
    expect(p.action).toBe("decrease_budget");
    expect(p.newDailyBudget).toBe(14);
  });
  it("scales winners within caps", () => {
    const p = proposeOptimization(m({ purchases: 10, purchaseValue: 400, dailyBudget: 28 }), s);
    expect(p.action).toBe("scale_budget");
    expect(p.newDailyBudget).toBe(30);
  });
  it("refreshes creative on low CTR", () => expect(proposeOptimization(m({ clicks: 50, purchases: 5, purchaseValue: 150 }), s).action).toBe("refresh_creative"));
});
