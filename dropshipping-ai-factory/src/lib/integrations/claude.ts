// Claude integration for copywriting / creative agents, via the official Anthropic SDK with
// structured outputs (zod schema -> validated `parsed_output`).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { integrations } from "../config";
import { claudeCost } from "../costs";

export interface ClaudeResult<T> {
  data: T;
  usage: { inputTokens: number; outputTokens: number; costUsd: number };
  model: string;
}

let client: Anthropic | null = null;
function getClient() {
  const { apiKey } = integrations.claude();
  if (!apiKey) throw new Error("Claude is not configured (ANTHROPIC_API_KEY missing).");
  client ??= new Anthropic({ apiKey });
  return client;
}

export async function claudeStructured<S extends z.ZodType>(
  schema: S,
  system: string,
  prompt: string,
): Promise<ClaudeResult<z.infer<S>>> {
  const { model } = integrations.claude();
  const response = await getClient().beta.messages.parse({
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: "user", content: prompt }],
    output_config: { format: betaZodOutputFormat(schema), effort: "medium" },
    // Server-side refusal fallback: if the primary model declines, the API re-runs the
    // request on a fallback model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  if (response.stop_reason === "refusal") {
    throw new Error(`Claude declined the request (${response.stop_details?.category ?? "unspecified"}).`);
  }
  if (response.stop_reason === "max_tokens") throw new Error("Claude output was truncated (max_tokens).");
  if (!response.parsed_output) throw new Error("Claude output failed schema validation.");
  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;
  return {
    data: response.parsed_output as z.infer<S>,
    usage: { inputTokens, outputTokens, costUsd: claudeCost(inputTokens, outputTokens) },
    model: response.model,
  };
}

/** Lightweight connectivity check (lists models; no tokens consumed). */
export async function claudePing() {
  const page = await getClient().models.list({ limit: 1 });
  return { ok: true, sampleModel: page.data[0]?.id ?? null };
}
