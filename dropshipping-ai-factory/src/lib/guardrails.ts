// Financial guardrails. Every action that spends money, publishes, or changes an external
// system goes through these checks. They are pure functions so they are fully unit-tested.
import type { FinancialSettings, Task } from "./types";

export class GuardrailError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "GuardrailError";
  }
}

export function assertNotHalted(s: FinancialSettings) {
  if (s.emergencyStop) {
    throw new GuardrailError("EMERGENCY_STOP", "Emergency stop is active: all agents are frozen.");
  }
}

/** Sum of AI usage cost (task.cost) recorded on tasks created today (UTC). */
export function aiSpendToday(tasks: Task[], now = new Date()): number {
  const day = now.toISOString().slice(0, 10);
  return tasks
    .filter((t) => t.createdAt.slice(0, 10) === day)
    .reduce((acc, t) => acc + (Number(t.cost) || 0), 0);
}

export function assertAiBudget(s: FinancialSettings, spentToday: number, nextEstimate = 0) {
  if (spentToday + nextEstimate > s.aiSpendLimit) {
    throw new GuardrailError(
      "AI_SPEND_LIMIT",
      `AI spend limit reached: $${spentToday.toFixed(2)} spent today, limit $${s.aiSpendLimit.toFixed(2)}.`,
    );
  }
}

export function assertMargin(s: FinancialSettings, netMarginPct: number) {
  if (netMarginPct < s.minMarginPct) {
    throw new GuardrailError(
      "MARGIN_TOO_LOW",
      `Net margin ${netMarginPct.toFixed(1)}% is below the configured minimum of ${s.minMarginPct}%.`,
    );
  }
}

export function assertCampaignBudget(s: FinancialSettings, dailyBudget: number, otherActiveDailyBudgets = 0) {
  if (dailyBudget <= 0) throw new GuardrailError("BUDGET_INVALID", "Daily budget must be positive.");
  if (dailyBudget > s.campaignBudgetMax) {
    throw new GuardrailError(
      "CAMPAIGN_BUDGET",
      `Campaign daily budget $${dailyBudget} exceeds the per-campaign max of $${s.campaignBudgetMax}.`,
    );
  }
  if (dailyBudget + otherActiveDailyBudgets > s.dailyBudgetMax) {
    throw new GuardrailError(
      "DAILY_BUDGET",
      `Total daily ad budget $${dailyBudget + otherActiveDailyBudgets} would exceed the daily max of $${s.dailyBudgetMax}.`,
    );
  }
}

/** Clamp a proposed budget into the allowed range (used by the Ads Optimizer). */
export function clampBudget(s: FinancialSettings, proposed: number, otherActiveDailyBudgets = 0) {
  const cap = Math.min(s.campaignBudgetMax, Math.max(0, s.dailyBudgetMax - otherActiveDailyBudgets));
  return Math.max(0, Math.min(proposed, cap));
}

/** True when the action must wait for a human decision before running. */
export function needsApproval(s: FinancialSettings, key: keyof FinancialSettings["requireApproval"] | null) {
  if (!key) return false;
  return s.requireApproval[key] !== false;
}
