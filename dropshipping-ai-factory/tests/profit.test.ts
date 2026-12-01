import { describe, expect, it } from "vitest";
import { calculateProfit } from "@/lib/agents/profit-calculator";

describe("Profit Calculator", () => {
  it("computes unit economics exactly", () => {
    const r = calculateProfit(
      { sellingPrice: 40, productCost: 10, shippingCost: 5, estimatedCpa: 12, paymentFeePct: 2.9, paymentFeeFixed: 0.3, platformFeePct: 0, returnRatePct: 3 },
      20,
    );
    // fees = 40*0.029 + 0.3 = 1.46 ; returns = 1.2 ; gross = 40-15-1.46-1.2 = 22.34 ; net = 10.34
    expect(r.fees).toBe(1.46);
    expect(r.returnsReserve).toBe(1.2);
    expect(r.grossProfitPerOrder).toBe(22.34);
    expect(r.netProfitPerOrder).toBe(10.34);
    expect(r.netMarginPct).toBe(25.85);
    expect(r.breakEvenCpa).toBe(22.34);
    expect(r.breakEvenRoas).toBe(1.79);
    expect(r.viable).toBe(true);
  });

  it("recommended price reaches the target margin", () => {
    const r = calculateProfit({ sellingPrice: 20, productCost: 10, shippingCost: 5, estimatedCpa: 12 }, 20, 30);
    expect(r.viable).toBe(false);
    const again = calculateProfit({ sellingPrice: r.recommendedPrice, productCost: 10, shippingCost: 5, estimatedCpa: 12 }, 20, 30);
    expect(again.netMarginPct).toBeCloseTo(30, 0);
  });

  it("flags unprofitable products", () => {
    const r = calculateProfit({ sellingPrice: 15, productCost: 10, shippingCost: 5, estimatedCpa: 10 }, 20);
    expect(r.netProfitPerOrder).toBeLessThan(0);
    expect(r.viable).toBe(false);
    expect(r.reasons.length).toBeGreaterThan(0);
  });

  it("rejects invalid input", () => {
    expect(() => calculateProfit({ sellingPrice: -1, productCost: 1, shippingCost: 1, estimatedCpa: 1 }, 20)).toThrow();
  });
});
