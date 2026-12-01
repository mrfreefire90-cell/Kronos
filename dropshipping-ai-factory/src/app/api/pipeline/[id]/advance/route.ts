import { handleError, json } from "@/lib/http";
import { advanceRun } from "@/lib/pipeline/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    return json(await advanceRun((await params).id));
  } catch (e) {
    return handleError(e);
  }
}
