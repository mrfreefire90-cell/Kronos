import { z } from "zod";
import { audit } from "@/lib/audit";
import { fromEnvironment } from "@/lib/config";
import { handleError, json } from "@/lib/http";
import { getStore } from "@/lib/store";
import { nowIso } from "@/lib/util";
import { currentActor } from "@/lib/auth/server";
import { VAULT_FIELDS, VAULT_NAMES, encryptSecret, ensureVaultLoaded, invalidateVault, vaultKey, vaultStatus } from "@/lib/vault";

export const dynamic = "force-dynamic";

/** Lists which credentials are set and where from. Values are NEVER returned. */
export async function GET() {
  try {
    await ensureVaultLoaded(0);
    const blobs = await getStore().listCredentialBlobs();
    const status = vaultStatus();
    return json({
      vaultEnabled: status.enabled,
      errors: status.errors,
      providers: Object.entries(VAULT_FIELDS).map(([provider, names]) => ({
        provider,
        fields: names.map((name) => {
          const blob = blobs.find((b) => b.name === name);
          return {
            name,
            source: fromEnvironment(name) ? "environment" : blob ? "vault" : "unset",
            updatedAt: blob?.updatedAt ?? null,
            updatedBy: blob?.updatedBy ?? null,
          };
        }),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}

const Body = z.object({ name: z.string().refine((n) => VAULT_NAMES.has(n), "Unknown credential name"), value: z.string().min(1).max(4096) });

/** Stores one credential, encrypted with AES-256-GCM. */
export async function PUT(req: Request) {
  try {
    const key = vaultKey();
    if (!key) return json({ error: "vault_disabled", message: "Set CREDENTIALS_ENCRYPTION_KEY on the server to store credentials from the UI." }, 400);
    const { name, value } = Body.parse(await req.json());
    if (fromEnvironment(name)) return json({ error: "env_locked", message: `${name} is set in the server environment, which takes precedence.` }, 409);
    await getStore().saveCredentialBlob({ name, ciphertext: encryptSecret(value.trim(), key), updatedAt: nowIso(), updatedBy: await currentActor() });
    invalidateVault();
    await audit("credential.set", name, {}); // the value is never logged
    return json({ ok: true, name });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const { name } = z.object({ name: z.string().refine((n) => VAULT_NAMES.has(n)) }).parse(await req.json());
    await getStore().deleteCredentialBlob(name);
    invalidateVault();
    await audit("credential.delete", name, {});
    return json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
