import { z } from "zod";
import { checkInternalAuth, handleError, json } from "@/lib/http";
import { advanceRun, startRun } from "@/lib/pipeline/engine";
import { StartPipelineSchema } from "@/lib/schemas";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Cmd = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start_run"), input: StartPipelineSchema }),
  z.object({ action: z.literal("advance_run"), runId: z.string() }),
  z.object({ action: z.literal("advance_all") }),
]);

/**
 * Inbound commands from n8n (scheduled ticks, external triggers). Approvals can NOT be given
 * through this endpoint: a human must approve in the app.
 */
export async function POST(req: Request) {
  if (!checkInternalAuth(req)) return json({ error: "unauthorized" }, 401);
  try {
    const cmd = Cmd.parse(await req.json());
    if (cmd.action === "start_run") return json({ run: await startRun(cmd.input) }, 201);
    if (cmd.action === "advance_run") return json(await advanceRun(cmd.runId));
    const runs = (await getStore().listRuns(100)).filter((r) => r.status === "running");
    const results = [];
    for (const r of runs) results.push(await advanceRun(r.id));
    return json({ advanced: results.length, results: results.map((r) => ({ runId: r.run.id, status: r.run.status, message: r.message })) });
  } catch (e) {
    return handleError(e);
  }
}
