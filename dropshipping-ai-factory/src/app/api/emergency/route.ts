import { z } from "zod";
import { handleError, json } from "@/lib/http";
import { setEmergencyStop } from "@/lib/pipeline/engine";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { active } = z.object({ active: z.boolean() }).parse(await req.json());
    return json(await setEmergencyStop(active));
  } catch (e) {
    return handleError(e);
  }
}
