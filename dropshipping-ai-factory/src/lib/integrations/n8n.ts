// Outbound events to n8n (see /n8n/workflows). Failures never break the pipeline.
import { integrations } from "../config";

export async function emitN8nEvent(event: string, payload: Record<string, unknown>) {
  const cfg = integrations.n8n();
  if (!cfg.baseUrl) return { delivered: false, reason: "n8n not configured" };
  try {
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/webhook/factory-events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cfg.webhookSecret ? { "X-Factory-Secret": cfg.webhookSecret } : {}) },
      body: JSON.stringify({ event, payload, at: new Date().toISOString() }),
    });
    return { delivered: res.ok, reason: res.ok ? null : `HTTP ${res.status}` };
  } catch (e) {
    return { delivered: false, reason: (e as Error).message };
  }
}
