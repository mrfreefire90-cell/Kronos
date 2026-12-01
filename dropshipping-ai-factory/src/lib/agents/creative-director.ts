// CREATIVE DIRECTOR — ad angles, hooks, scripts and visual prompts (Claude).
import { demoCreatives } from "../demo/data";
import { claudeStructured } from "../integrations/claude";
import { CreativePackSchema } from "../schemas";
import type { AgentContext, AgentResult } from "./types";

const SYSTEM = `You are a performance-marketing creative director for Meta ads.
Produce 3 distinct angles with hooks, short video scripts, visual prompts and CTAs, plus primary texts and headlines.
Comply with Meta advertising policies: no fake testimonials, no unverifiable claims, no before/after health claims, no invented statistics.`;

export async function runCreativeDirector(ctx: AgentContext): Promise<AgentResult> {
  const draft = ctx.prior.product_draft?.draft;
  if (!draft) throw new Error("Product draft missing.");
  if (ctx.mode === "demo") {
    const pack = demoCreatives(draft.title);
    await ctx.log(`Generated ${pack.angles.length} simulated creative angles.`);
    return { output: pack, aiCost: 0.03, simulated: true };
  }
  const res = await claudeStructured(
    CreativePackSchema,
    SYSTEM,
    `Product: ${draft.title}\nKey points: ${draft.bulletPoints.join("; ")}\nPrice: $${draft.priceUsd}`,
  );
  await ctx.log(`Generated ${res.data.angles.length} creative angles.`);
  return { output: { ...res.data, model: res.model }, aiCost: res.usage.costUsd, simulated: false };
}
