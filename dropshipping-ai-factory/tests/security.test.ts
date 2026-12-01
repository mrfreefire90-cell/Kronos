import { afterEach, describe, expect, it, vi } from "vitest";
import { authPolicy, signSession, verifySession } from "@/lib/auth/session";
import { decryptSecret, encryptSecret, loadVaultFromBlobs, vaultKey, vaultValue } from "@/lib/vault";
import { integrations } from "@/lib/config";

const SECRET = "x".repeat(40);

describe("session tokens", () => {
  it("round-trips and rejects tampering, wrong secret and expiry", async () => {
    const t = await signSession({ sub: "a@b.co", role: "admin", provider: "local" }, SECRET);
    expect((await verifySession(t, SECRET))?.sub).toBe("a@b.co");
    expect(await verifySession(t, "y".repeat(40))).toBeNull();
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "evil@x.co", role: "admin", provider: "local", exp: 9e9 })).toString("base64url");
    expect(await verifySession(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(await verifySession(`${body}.AAAA`, SECRET)).toBeNull();
    const expired = await signSession({ sub: "a@b.co", role: "admin", provider: "local" }, SECRET, -10);
    expect(await verifySession(expired, SECRET)).toBeNull();
    expect(await verifySession(undefined, SECRET)).toBeNull();
  });

  it("auth policy: required with a secret, disabled in demo, refused in live without one", () => {
    expect(authPolicy({ AUTH_SECRET: SECRET })).toBe("required");
    expect(authPolicy({ APP_MODE: "demo" })).toBe("disabled");
    expect(authPolicy({ APP_MODE: "live" })).toBe("misconfigured");
    expect(authPolicy({ APP_MODE: "live", AUTH_SECRET: "short" })).toBe("misconfigured");
  });
});

describe("local admin login", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("accepts only the configured credentials", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("AUTH_ADMIN_EMAIL", "Owner@Shop.com");
    vi.stubEnv("AUTH_ADMIN_PASSWORD", "correct horse battery");
    const { authenticate, authProvider } = await import("@/lib/auth/server");
    expect(authProvider()).toBe("local");
    expect(await authenticate("owner@shop.com", "correct horse battery")).toEqual({ email: "owner@shop.com", provider: "local" });
    expect(await authenticate("owner@shop.com", "wrong")).toBeNull();
    expect(await authenticate("other@shop.com", "correct horse battery")).toBeNull();
  });
});

describe("credential vault (AES-256-GCM)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    loadVaultFromBlobs([], null);
  });

  it("encrypts with a random IV and detects tampering / wrong keys", () => {
    const key = vaultKey("a passphrase that is long enough")!;
    const c1 = encryptSecret("sk-secret", key);
    const c2 = encryptSecret("sk-secret", key);
    expect(c1).not.toEqual(c2);
    expect(c1).not.toContain("sk-secret");
    expect(decryptSecret(c1, key)).toBe("sk-secret");
    const buf = Buffer.from(c1, "base64");
    buf[buf.length - 1] ^= 1;
    expect(() => decryptSecret(buf.toString("base64"), key)).toThrow();
    expect(() => decryptSecret(c1, vaultKey("another passphrase entirely!!")!)).toThrow();
  });

  it("parses hex/base64 keys and rejects short ones", () => {
    expect(vaultKey("ab".repeat(32))!.length).toBe(32);
    expect(vaultKey(Buffer.alloc(32, 7).toString("base64"))!.length).toBe(32);
    expect(vaultKey("short")).toBeNull();
    expect(vaultKey(undefined)).toBeNull();
  });

  it("vault values feed integrations; environment variables take precedence", () => {
    const key = vaultKey("a passphrase that is long enough")!;
    vi.stubEnv("XAI_API_KEY", "");
    const res = loadVaultFromBlobs([{ name: "XAI_API_KEY", ciphertext: encryptSecret("from-vault", key), updatedAt: "", updatedBy: "t" }], key);
    expect(res.errors).toEqual([]);
    expect(vaultValue("XAI_API_KEY")).toBe("from-vault");
    expect(integrations.grok().apiKey).toBe("from-vault");
    vi.stubEnv("XAI_API_KEY", "from-env");
    expect(integrations.grok().apiKey).toBe("from-env");
  });

  it("reports undecryptable blobs instead of crashing", () => {
    const res = loadVaultFromBlobs([{ name: "XAI_API_KEY", ciphertext: "AAAA", updatedAt: "", updatedBy: "t" }], vaultKey("a passphrase that is long enough"));
    expect(res.errors[0]).toMatch(/cannot decrypt/);
  });
});
