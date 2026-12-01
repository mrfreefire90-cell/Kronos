// VIDEO GENERATOR — builds a Remotion composition spec; submits to a provider when configured.
import { isConfigured } from "../config";
import { submitToVideoProvider } from "../integrations/video";
import { VideoSpecSchema, type VideoSpec } from "../schemas";
import type { AgentContext, AgentResult } from "./types";

export function buildVideoSpec(productName: string, hooks: string[], price: number, cta: string): VideoSpec {
  return VideoSpecSchema.parse({
    compositionId: "AdVideo",
    fps: 30,
    durationInFrames: 30 * 15,
    width: 1080,
    height: 1920,
    props: { productName, hooks: hooks.slice(0, 3), price: `$${price.toFixed(2)}`, cta, accent: "#39ff88" },
    renderStatus: "spec_ready",
    outputUrl: null,
  });
}

export async function runVideoGenerator(ctx: AgentContext): Promise<AgentResult> {
  const draft = ctx.prior.product_draft?.draft;
  const creatives = ctx.prior.ad_creatives;
  if (!draft || !creatives) throw new Error("Draft or creatives missing.");
  const spec = buildVideoSpec(
    draft.title,
    creatives.angles.map((a: any) => a.hook),
    draft.priceUsd,
    creatives.angles[0]?.cta ?? "Shop now",
  );
  const renderCommand = `cd remotion && npx remotion render src/index.ts AdVideo out/ad.mp4 --props='${JSON.stringify(spec.props)}'`;
  if (ctx.mode === "live" && isConfigured("video")) {
    const job = await submitToVideoProvider(spec);
    await ctx.log(`Submitted to video provider: job ${job.id} (${job.status}).`);
    return {
      output: { spec: { ...spec, renderStatus: "provider_submitted", outputUrl: job.url ?? null }, job, renderCommand },
      aiCost: 0,
      simulated: false,
    };
  }
  await ctx.log("Remotion spec ready (no provider configured; render locally with the command shown).");
  return { output: { spec, renderCommand }, aiCost: 0, simulated: ctx.mode === "demo" };
}
