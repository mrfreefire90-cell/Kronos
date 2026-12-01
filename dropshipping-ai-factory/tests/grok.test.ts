import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GROK_SYSTEM_PROMPT, grokResearch, sanitizeUnverified } from "@/lib/integrations/grok";

const mockFetch = (content: unknown, status = 200) =>
  vi.fn(async () =>
    new Response(JSON.stringify({ model: "grok-test", usage: { prompt_tokens: 1000, completion_tokens: 500 }, choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] }), { status }),
  ) as unknown as typeof fetch;

const product = (o: object = {}) => ({ name: "Widget", category: "Home", description: "d", supplierCostUsd: 5, suggestedPriceUsd: 20, demandSignal: "high", trendEvidence: "rising", sources: [{ title: "s", url: "https://example.org/a" }], ...o });

describe("Grok Bot", () => {
  beforeEach(() => vi.stubEnv("XAI_API_KEY", "test-key"));
  afterEach(() => vi.unstubAllEnvs());

  it("system prompt forbids fabrication", () => {
    expect(GROK_SYSTEM_PROMPT).toMatch(/Never invent/);
    expect(GROK_SYSTEM_PROMPT).toMatch(/null/);
  });

  it("sends a json_schema response_format and validates output", async () => {
    const f = mockFetch({ products: [product()], dataConfidence: "verified", notes: "" });
    const res = await grokResearch("product_research", "pets", "US", f);
    expect(res.data.products[0].supplierCostUsd).toBe(5);
    expect(res.usage.costUsd).toBeGreaterThan(0);
    const body = JSON.parse((f as any).mock.calls[0][1].body);
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages[0].role).toBe("system");
  });

  it("nulls out unsourced numbers and downgrades confidence", async () => {
    const f = mockFetch({ products: [product({ sources: [] })], dataConfidence: "verified", notes: "" });
    const res = await grokResearch("product_research", "pets", "US", f);
    expect(res.data.products[0].supplierCostUsd).toBeNull();
    expect(res.data.products[0].suggestedPriceUsd).toBeNull();
    expect(res.data.products[0].demandSignal).toBe("unknown");
    expect(res.data.dataConfidence).toBe("unknown");
    expect(res.warnings.length).toBe(1);
  });

  it("rejects invalid JSON and schema violations", async () => {
    await expect(grokResearch("product_research", "pets", "US", mockFetch("not json"))).rejects.toThrow(/invalid JSON/);
    await expect(grokResearch("product_research", "pets", "US", mockFetch({ products: "nope" }))).rejects.toThrow(/schema validation/);
  });

  it("surfaces API errors", async () => {
    await expect(grokResearch("product_research", "pets", "US", mockFetch({}, 401))).rejects.toThrow(/401/);
  });

  it("fails clearly without an API key", async () => {
    vi.stubEnv("XAI_API_KEY", "");
    await expect(grokResearch("product_research", "pets")).rejects.toThrow(/not configured/);
  });

  it("competitor sanitizer removes unsourced prices", () => {
    const { data } = sanitizeUnverified("competitor_analysis", {
      competitors: [{ storeName: "X", url: "not a url", priceUsd: 10, positioning: "", strengths: [], weaknesses: [] }],
      priceRange: { minUsd: 10, maxUsd: 10 },
      saturation: "high",
      sources: [],
      dataConfidence: "verified",
      notes: "",
    });
    expect(data.competitors[0].priceUsd).toBeNull();
    expect(data.competitors[0].url).toBeNull();
    expect(data.saturation).toBe("unknown");
    expect(data.dataConfidence).toBe("unknown");
  });
});
