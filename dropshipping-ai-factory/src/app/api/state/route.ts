import { handleError, json } from "@/lib/http";
import { buildSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";

/** Snapshot for the factory UI: agents + derived robot states, runs, tasks, settings, worker. */
export async function GET() {
  try {
    return json(await buildSnapshot());
  } catch (e) {
    return handleError(e);
  }
}
