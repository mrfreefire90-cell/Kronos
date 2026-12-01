// Video generation. The Video Generator always produces a Remotion composition spec
// (see /remotion). If an external provider is configured, the spec is submitted to it
// using a simple generic contract: POST {VIDEO_PROVIDER_API_URL}/render -> { id, status, url? }.
import { integrations } from "../config";
import type { VideoSpec } from "../schemas";

export async function submitToVideoProvider(spec: VideoSpec) {
  const v = integrations.video();
  if (!v.provider || !v.apiUrl) throw new Error("No video provider configured.");
  const res = await fetch(`${v.apiUrl.replace(/\/$/, "")}/render`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(v.apiKey ? { Authorization: `Bearer ${v.apiKey}` } : {}) },
    body: JSON.stringify({ composition: spec.compositionId, props: spec.props, fps: spec.fps, durationInFrames: spec.durationInFrames, width: spec.width, height: spec.height }),
  });
  if (!res.ok) throw new Error(`Video provider ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as { id: string; status: string; url?: string };
}
