"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { api } from "@/lib/client";

interface Field {
  name: string;
  source: "environment" | "vault" | "unset";
  updatedAt: string | null;
  updatedBy: string | null;
}
interface Data {
  vaultEnabled: boolean;
  errors: string[];
  providers: { provider: string; fields: Field[] }[];
}

/** Write-only credential entry. Values are encrypted server-side and never shown again. */
export function CredentialsPanel({ provider, onSaved }: { provider: string; onSaved?: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api<Data>("/api/credentials").then(setData).catch((e) => setMsg((e as Error).message));
  useEffect(() => {
    load();
  }, []);
  const p = data?.providers.find((x) => x.provider === provider);
  if (!data || !p) return null;

  const save = async () => {
    setMsg(null);
    try {
      for (const [name, value] of Object.entries(values)) if (value.trim()) await api("/api/credentials", { method: "PUT", body: { name, value } });
      setValues({});
      setMsg("Saved (encrypted).");
      await load();
      onSaved?.();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <div className="mt-2 space-y-1.5 border-t border-factory-line pt-2">
      {!data.vaultEnabled && <p className="text-[11px] text-slate-500">UI entry disabled: set CREDENTIALS_ENCRYPTION_KEY on the server, or use environment variables.</p>}
      {p.fields.map((f) => (
        <div key={f.name} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[200px_1fr_auto]">
          <span className="font-mono text-[10px] text-slate-400">{f.name}</span>
          <input
            className="input max-sm:col-span-2 max-sm:row-start-2"
            type="password"
            autoComplete="off"
            disabled={!data.vaultEnabled || f.source === "environment"}
            placeholder={f.source === "environment" ? "set in environment" : f.source === "vault" ? "•••••••• (stored, encrypted)" : "not set"}
            value={values[f.name] ?? ""}
            onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
          />
          <span className={clsx("tag", f.source === "unset" ? "bg-slate-500/20 text-slate-400" : "bg-factory-neon/15 text-factory-neon")}>{f.source}</span>
        </div>
      ))}
      {data.vaultEnabled && (
        <div className="flex items-center gap-2">
          <button className="btn-ghost" onClick={save} disabled={!Object.values(values).some((v) => v.trim())}>Save encrypted</button>
          {msg && <span className="text-[11px] text-slate-400">{msg}</span>}
        </div>
      )}
      {data.errors.length > 0 && <p className="text-[11px] text-factory-danger">{data.errors.join(" · ")}</p>}
    </div>
  );
}
