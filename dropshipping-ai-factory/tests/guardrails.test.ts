import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/store/types";
import { GuardrailError, aiSpendToday, assertAiBudget, assertCampaignBudget, assertMargin, assertNotHalted, clampBudget, needsApproval } from "@/lib/guardrails";
import type { Task } from "@/lib/types";

const s = { ...DEFAULT_SETTINGS, dailyBudgetMax: 50, campaignBudgetMax: 30, minMarginPct: 20, aiSpendLimit: 1 };

describe("guardrails", () => {
  it("emergency stop blocks everything", () => {
    expect(() => assertNotHalted({ ...s, emergencyStop: true })).toThrow(GuardrailError);
    expect(() => assertNotHalted(s)).not.toThrow();
  });
  it("campaign budget caps", () => {
    expect(() => assertCampaignBudget(s, 31)).toThrow(/per-campaign/);
    expect(() => assertCampaignBudget(s, 30, 25)).toThrow(/daily max/);
    expect(() => assertCampaignBudget(s, 20, 25)).not.toThrow();
    expect(() => assertCampaignBudget(s, 0)).toThrow();
  });
  it("clamps budgets", () => {
    expect(clampBudget(s, 100)).toBe(30);
    expect(clampBudget(s, 100, 40)).toBe(10);
    expect(clampBudget(s, 100, 60)).toBe(0);
  });
  it("minimum margin", () => {
    expect(() => assertMargin(s, 19.9)).toThrow(/below/);
    expect(() => assertMargin(s, 20)).not.toThrow();
  });
  it("AI spend limit uses today's task cost", () => {
    const today = new Date().toISOString();
    const tasks = [{ createdAt: today, cost: 0.6 }, { createdAt: today, cost: 0.5 }, { createdAt: "2000-01-01T00:00:00Z", cost: 99 }] as Task[];
    expect(aiSpendToday(tasks)).toBeCloseTo(1.1);
    expect(() => assertAiBudget(s, aiSpendToday(tasks))).toThrow(/AI spend limit/);
  });
  it("approvals default to required", () => {
    expect(needsApproval(s, "launchCampaign")).toBe(true);
    expect(needsApproval({ ...s, requireApproval: { ...s.requireApproval, launchCampaign: false } }, "launchCampaign")).toBe(false);
    expect(needsApproval(s, null)).toBe(false);
  });
});
