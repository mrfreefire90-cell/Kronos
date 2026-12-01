// Encrypted credential vault. Secrets entered in Settings are encrypted with AES-256-GCM
// (key: CREDENTIALS_ENCRYPTION_KEY) before they reach the database, and are never sent
// back to the browser. Environment variables always take precedence over vault values.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { CredentialBlob } from "./types";

/** Only these names can be stored; anything else (APP_MODE, AUTH_SECRET...) is rejected. */
export const VAULT_FIELDS: Record<string, string[]> = {
  shopify: ["SHOPIFY_STORE_DOMAIN", "SHOPIFY_ADMIN_ACCESS_TOKEN", "SHOPIFY_API_VERSION"],
  meta: ["META_ACCESS_TOKEN", "META_AD_ACCOUNT_ID", "META_PAGE_ID", "META_PIXEL_ID", "META_API_VERSION"],
  grok: ["XAI_API_KEY", "GROK_MODEL"],
  claude: ["ANTHROPIC_API_KEY", "CLAUDE_MODEL"],
  n8n: ["N8N_BASE_URL", "N8N_WEBHOOK_SECRET"],
  video: ["VIDEO_PROVIDER", "VIDEO_PROVIDER_API_URL", "VIDEO_PROVIDER_API_KEY"],
};
export const VAULT_NAMES = new Set(Object.values(VAULT_FIELDS).flat());

/** Key from CREDENTIALS_ENCRYPTION_KEY: 32 bytes as base64/hex, or any passphrase (SHA-256). */
export function vaultKey(raw = process.env.CREDENTIALS_ENCRYPTION_KEY): Buffer | null {
  if (!raw || raw.trim().length < 16) return null;
  const v = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(v)) return Buffer.from(v, "hex");
  const b = Buffer.from(v, "base64");
  if (b.length === 32 && /^[A-Za-z0-9+/=]+$/.test(v)) return b;
  return createHash("sha256").update(v).digest();
}

export function encryptSecret(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(plaintext, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}

export function decryptSecret(ciphertext: string, key: Buffer): string {
  const buf = Buffer.from(ciphertext, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}

// ---- in-memory cache of decrypted values, read synchronously by config.ts ----
const g = globalThis as unknown as { __vault?: { values: Map<string, string>; loadedAt: number; errors: string[] } };
const cache = () => (g.__vault ??= { values: new Map<string, string>(), loadedAt: 0, errors: [] as string[] });

export function vaultValue(name: string): string | undefined {
  return cache().values.get(name);
}

export function loadVaultFromBlobs(blobs: CredentialBlob[], key: Buffer | null) {
  const c = cache();
  c.values = new Map();
  c.errors = [] as string[];
  if (key) {
    for (const b of blobs) {
      try {
        c.values.set(b.name, decryptSecret(b.ciphertext, key));
      } catch {
        c.errors.push(`${b.name}: cannot decrypt (wrong CREDENTIALS_ENCRYPTION_KEY?)`);
      }
    }
  }
  c.loadedAt = Date.now();
  return c;
}

export function vaultStatus() {
  const c = cache();
  return { enabled: !!vaultKey(), loadedAt: c.loadedAt, names: [...c.values.keys()], errors: c.errors };
}

/** Refresh the cache from the store at most every `maxAgeMs`. */
export async function ensureVaultLoaded(maxAgeMs = 60_000) {
  const c = cache();
  if (Date.now() - c.loadedAt < maxAgeMs) return;
  const { getStore } = await import("./store");
  loadVaultFromBlobs(await getStore().listCredentialBlobs(), vaultKey());
}

export function invalidateVault() {
  cache().loadedAt = 0;
}
