import { handleError, json } from "@/lib/http";
import { startRun } from "@/lib/pipeline/engine";
import { StartPipelineSchema } from "@/lib/schemas";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return json({ runs: await getStore().listRuns(50) });
  } catch (e) {
    return handleError(e);
  }
}

/** Start a new pipeline run. It is advanced step by step via /api/pipeline/{id}/advance. */
export async function POST(req: Request) {
  try {
    const input = StartPipelineSchema.parse(await req.json());
    return json({ run: await startRun(input) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
