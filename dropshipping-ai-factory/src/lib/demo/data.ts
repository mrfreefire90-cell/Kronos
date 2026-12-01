// SIMULATED DATA for demo mode. Everything generated here is fictional, deterministic
// (seeded by the niche), and always flagged `simulated: true` so it can never be confused
// with real sales, prices or trends.
import type { AdMetrics, CompetitorAnalysis, CreativePack, ProductDraft, ProductResearch } from "../schemas";
import type { DailyMetric } from "../types";
import { isoDate, round2, seededRandom } from "../util";

export const DEMO_LABEL = "SIMULATED DEMO DATA — not real market data";

const PRODUCT_TEMPLATES = [
  { name: "Ergonomic Posture Trainer", category: "Health & Wellness" },
  { name: "Magnetic Cable Organizer", category: "Tech Accessories" },
  { name: "Portable Neck Fan", category: "Summer Gadgets" },
  { name: "LED Sunset Projection Lamp", category: "Home Decor" },
  { name: "Self-Cleaning Pet Brush", category: "Pet Supplies" },
  { name: "Collapsible Silicone Water Bottle", category: "Outdoor" },
  { name: "Mini Handheld Milk Frother", category: "Kitchen" },
];

export function demoProductResearch(niche: string): ProductResearch {
  const r = seededRandom(`research:${niche}`);
  const picks = [...PRODUCT_TEMPLATES].sort(() => r() - 0.5).slice(0, 3);
  return {
    products: picks.map((p) => {
      const cost = round2(3 + r() * 12);
      return {
        name: `${p.name} (${niche})`,
        category: p.category,
        description: `Simulated candidate for the "${niche}" niche.`,
        supplierCostUsd: cost,
        suggestedPriceUsd: round2(Math.round(cost * 2.5 + 24 + r() * 10) - 0.01),
        demandSignal: (["high", "medium", "low"] as const)[Math.floor(r() * 3)],
        trendEvidence: "Simulated — no real trend data in demo mode.",
        sources: [{ title: "Demo dataset (fictional)", url: "https://example.com/demo-dataset" }],
      };
    }),
    dataConfidence: "unknown",
    notes: DEMO_LABEL,
  };
}

export function demoCompetitors(niche: string, basePrice: number): CompetitorAnalysis {
  const r = seededRandom(`competitors:${niche}`);
  const comps = ["Demo Store Alpha", "Demo Store Beta", "Demo Store Gamma"].map((storeName) => ({
    storeName,
    url: null,
    priceUsd: round2(basePrice * (0.8 + r() * 0.5)),
    positioning: ["Budget", "Premium", "Bundle-focused"][Math.floor(r() * 3)],
    strengths: ["Fast shipping (simulated)"],
    weaknesses: ["Weak product photography (simulated)"],
  }));
  const prices = comps.map((c) => c.priceUsd!);
  return {
    competitors: comps,
    priceRange: { minUsd: Math.min(...prices), maxUsd: Math.max(...prices) },
    saturation: (["low", "medium", "high"] as const)[Math.floor(r() * 3)],
    sources: [{ title: "Demo dataset (fictional)", url: "https://example.com/demo-dataset" }],
    dataConfidence: "unknown",
    notes: DEMO_LABEL,
  };
}

export function demoProductDraft(name: string, price: number): ProductDraft {
  return {
    title: name.replace(/\s*\(.*\)$/, ""),
    descriptionHtml: `<p><strong>${name}</strong> — demo product description generated in demo mode.</p><ul><li>Benefit one</li><li>Benefit two</li><li>Benefit three</li></ul>`,
    bulletPoints: ["Benefit one (demo)", "Benefit two (demo)", "Benefit three (demo)"],
    tags: ["demo", "ai-factory"],
    priceUsd: price,
    compareAtPriceUsd: round2(price * 1.4),
    imagePrompts: [`Studio product shot of ${name}, soft light, white background`, `Lifestyle photo of ${name} in use`],
    seoTitle: name.slice(0, 70),
    seoDescription: `Demo SEO description for ${name}.`.slice(0, 320),
  };
}

export function demoCreatives(name: string): CreativePack {
  return {
    angles: [
      { hook: `Stop scrolling — this ${name} fixes it in 10 seconds`, script: "Problem → demo → result → CTA (demo script)", visualPrompt: `Close-up of ${name} solving the problem`, cta: "Shop now" },
      { hook: `Why everyone is switching to the ${name}`, script: "Social proof montage → features → offer (demo script)", visualPrompt: `UGC-style selfie video with ${name}`, cta: "Get yours" },
      { hook: "I didn't expect this to work...", script: "Skeptic → surprise → recommendation (demo script)", visualPrompt: "Reaction shot, natural light", cta: "Try it risk-free" },
    ],
    primaryTexts: [`Meet the ${name}. (Demo copy)`],
    headlines: [`The ${name} you need`, "Limited launch offer"],
  };
}

export function demoAdMetrics(campaignId: string, dailyBudget: number, seed: string): AdMetrics {
  const r = seededRandom(`ads:${seed}`);
  const spend = round2(dailyBudget * 7 * (0.7 + r() * 0.3));
  const impressions = Math.round(spend * (60 + r() * 60));
  const clicks = Math.round(impressions * (0.006 + r() * 0.02));
  const purchases = Math.round(clicks * (0.01 + r() * 0.035));
  return { campaignId, spend, impressions, clicks, purchases, purchaseValue: round2(purchases * (25 + r() * 20)), dailyBudget };
}

/** 120 days of fictional store metrics for the demo dashboard. */
export function demoDailyMetrics(days = 120, seed = "demo-store", end = new Date()): DailyMetric[] {
  const r = seededRandom(seed);
  const out: DailyMetric[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    const growth = 1 + (days - i) / days;
    const sessions = Math.round(400 * growth * (0.8 + r() * 0.4));
    const orders = Math.round(sessions * (0.015 + r() * 0.02));
    const revenue = round2(orders * (32 + r() * 10));
    const impressions = Math.round(sessions * (35 + r() * 15));
    out.push({
      date: isoDate(d),
      revenue,
      cogs: round2(revenue * 0.32),
      adSpend: round2(revenue * (0.28 + r() * 0.15)),
      aiCost: round2(0.2 + r() * 0.8),
      fees: round2(revenue * 0.029 + orders * 0.3),
      orders,
      sessions,
      clicks: Math.round(sessions * 0.92),
      impressions,
      simulated: true,
    });
  }
  return out;
}
