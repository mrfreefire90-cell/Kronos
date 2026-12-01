// AI usage cost estimation. Prices are USD per 1M tokens and can be overridden via env
// because provider pricing changes; keep them in sync with the providers' pricing pages.
const num = (k: string, d: number) => {
  const v = Number(process.env[k]);
  return Number.isFinite(v) && v > 0 ? v : d;
};

export function claudeCost(inputTokens: number, outputTokens: number): number {
  const inP = num("CLAUDE_PRICE_INPUT_PER_MTOK", 4);
  const outP = num("CLAUDE_PRICE_OUTPUT_PER_MTOK", 20);
  return (inputTokens * inP + outputTokens * outP) / 1_000_000;
}

export function grokCost(inputTokens: number, outputTokens: number): number {
  const inP = num("GROK_PRICE_INPUT_PER_MTOK", 3);
  const outP = num("GROK_PRICE_OUTPUT_PER_MTOK", 15);
  return (inputTokens * inP + outputTokens * outP) / 1_000_000;
}
