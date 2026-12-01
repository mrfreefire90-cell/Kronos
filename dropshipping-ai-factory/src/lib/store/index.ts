import { getMode, integrations, isConfigured } from "../config";
import { emitChange } from "../events";
import { MemoryStore } from "./memory";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";

export type { Store } from "./types";
export { DEFAULT_SETTINGS } from "./types";

const g = globalThis as unknown as { __factoryStore?: Store };

const MUTATING = /^(create|update|save|add|upsert|delete)/;

/** Wraps a store so every successful write emits a realtime "change" event. */
function withEvents(store: Store): Store {
  return new Proxy(store, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v !== "function" || typeof prop !== "string" || !MUTATING.test(prop)) return typeof v === "function" ? v.bind(target) : v;
      return async (...args: unknown[]) => {
        const out = await v.apply(target, args);
        emitChange(prop);
        return out;
      };
    },
  });
}

/**
 * Live mode with Supabase configured -> SupabaseStore. Otherwise an in-memory store
 * (demo mode, local dev, tests). Cached on globalThis so Next.js hot reload keeps state.
 */
export function getStore(): Store {
  if (!g.__factoryStore) {
    if (getMode() === "live" && isConfigured("supabase")) {
      const s = integrations.supabase();
      g.__factoryStore = withEvents(new SupabaseStore(s.url!, s.serviceRoleKey!));
    } else {
      g.__factoryStore = withEvents(new MemoryStore());
    }
  }
  return g.__factoryStore;
}

/** Test helper. */
export function setStore(s: Store) {
  g.__factoryStore = withEvents(s);
}
