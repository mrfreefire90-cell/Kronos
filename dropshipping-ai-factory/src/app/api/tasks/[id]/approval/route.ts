import { handleError, json } from "@/lib/http";
import { decideApproval } from "@/lib/pipeline/engine";
import { ApprovalDecisionSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { decision, note } = ApprovalDecisionSchema.parse(await req.json());
    return json(await decideApproval((await params).id, decision, note));
  } catch (e) {
    return handleError(e);
  }
}
