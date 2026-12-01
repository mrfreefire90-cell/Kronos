import { runReport } from "@/lib/agents/ceo";
import { handleError, json } from "@/lib/http";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const run = await getStore().getRun(id);
    if (!run) throw new Error("Run not found");
    return json({ report: runReport(run, await getStore().listTasks({ runId: id })) });
  } catch (e) {
    return handleError(e);
  }
}
