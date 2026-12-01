// SHOPIFY BUILDER — writes the product draft (Claude) and, after approval, publishes it (Shopify).
import { demoProductDraft } from "../demo/data";
import { claudeStructured } from "../integrations/claude";
import { shopifyCreateProduct } from "../integrations/shopify";
import { ProductDraftSchema, type ProductDraft } from "../schemas";
import { newId } from "../util";
import type { AgentContext, AgentResult } from "./types";

const SYSTEM = `You are an ecommerce copywriter. Write a Shopify product listing.
Never invent certifications, medical claims, reviews, ratings, sales numbers or guarantees.
Only describe features that follow from the product information given.`;

export async function runShopifyDraft(ctx: AgentContext): Promise<AgentResult> {
  const profit = ctx.prior.profitability;
  if (!profit) throw new Error("Profitability results missing.");
  const name: string = profit.product.name;
  const price: number = profit.assumptions.sellingPrice;
  if (ctx.mode === "demo") {
    const draft = demoProductDraft(name, price);
    await ctx.log(`Drafted listing "${draft.title}" at $${price} (simulated).`);
    return { output: { draft }, aiCost: 0.02, simulated: true };
  }
  const res = await claudeStructured(
    ProductDraftSchema,
    SYSTEM,
    `Product: ${name}\nCategory: ${profit.product.category}\nInfo: ${profit.product.description}\nPrice (fixed, do not change): ${price}\nReturn priceUsd = ${price}.`,
  );
  const draft = { ...res.data, priceUsd: price }; // price is owned by the Profit Calculator, not the LLM
  await ctx.log(`Drafted listing "${draft.title}".`);
  return { output: { draft, model: res.model }, aiCost: res.usage.costUsd, simulated: false };
}

/** Preview of the external action (runs before approval). */
export async function previewShopifyPublish(ctx: AgentContext): Promise<AgentResult> {
  const draft = ctx.prior.product_draft?.draft as ProductDraft | undefined;
  if (!draft) throw new Error("Product draft missing.");
  return { output: { action: "shopify.productCreate", status: "ACTIVE", draft }, aiCost: 0, simulated: ctx.mode === "demo" };
}

/** External action — only runs after approval. */
export async function commitShopifyPublish(ctx: AgentContext): Promise<Record<string, unknown>> {
  const draft = ctx.prior.product_draft?.draft as ProductDraft;
  if (ctx.mode === "demo") {
    await ctx.log("Simulated publish — nothing was sent to Shopify.");
    return { published: { productId: `gid://shopify/Product/DEMO-${newId("p")}`, status: "ACTIVE", simulated: true } };
  }
  const res = await shopifyCreateProduct(draft, "ACTIVE");
  await ctx.log(`Published to Shopify: ${res.productId} (${res.handle}).`);
  return { published: res };
}
