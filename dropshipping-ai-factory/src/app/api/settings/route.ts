import { audit } from "@/lib/audit";
import { handleError, json } from "@/lib/http";
import { log } from "@/lib/logger";
import { FinancialSettingsSchema } from "@/lib/schemas";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return json({ settings: await getStore().getSettings() });
  } catch (e) {
    return handleError(e);
  }
}

export async function PUT(req: Request) {
  try {
    const next = FinancialSettingsSchema.parse(await req.json());
    const cur = await getStore().getSettings();
    // The emergency stop has its own endpoint (it also pauses campaigns); keep it unchanged here.
    const saved = await getStore().saveSettings({ ...next, emergencyStop: cur.emergencyStop });
    await log("ceo", "Financial settings updated.");
    const changed = Object.fromEntries(
      Object.entries(saved).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((cur as any)[k])).map(([k, v]) => [k, { from: (cur as any)[k], to: v }]),
    );
    await audit("settings.update", "financial_settings", changed);
    return json({ settings: saved });
  } catch (e) {
    return handleError(e);
  }
}
