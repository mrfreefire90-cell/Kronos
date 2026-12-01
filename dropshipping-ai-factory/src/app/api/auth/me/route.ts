import { authProvider, currentUser } from "@/lib/auth/server";
import { authPolicy } from "@/lib/auth/session";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  return json({ policy: authPolicy(), provider: authProvider(), user: user ? { email: user.sub, role: user.role } : null });
}
