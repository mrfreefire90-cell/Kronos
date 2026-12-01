"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { api } from "@/lib/client";

const LINKS = [
  { href: "/", label: "Factory" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/tasks", label: "Tasks & Approvals" },
  { href: "/audit", label: "Audit" },
  { href: "/settings", label: "Settings" },
];

export function Nav({ mode, user, authPolicy }: { mode: "demo" | "live"; user: string | null; authPolicy: "required" | "disabled" | "misconfigured" }) {
  const path = usePathname();
  const router = useRouter();
  if (path === "/login") return null;
  return (
    <header className="sticky top-0 z-40 border-b border-factory-line bg-factory-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-2 font-mono text-sm font-bold tracking-widest text-factory-neon">
          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-factory-neon shadow-[0_0_12px_#39ff88]" />
          <span className="max-sm:hidden">DROPSHIPPING AI FACTORY</span>
          <span className="sm:hidden">AI FACTORY</span>
        </Link>
        <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={clsx("whitespace-nowrap rounded-md px-3 py-1 text-sm", path === l.href ? "bg-factory-neon/15 text-factory-neon" : "text-slate-400 hover:text-slate-100")}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user && <span className="max-w-[160px] truncate text-xs text-slate-400 max-sm:hidden">{user}</span>}
          {user && (
            <button className="btn-ghost py-1 text-xs" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); router.replace("/login"); }}>
              Log out
            </button>
          )}
          {authPolicy === "disabled" && <span className="tag bg-slate-500/20 text-slate-300" title="Set AUTH_SECRET to require login">auth off</span>}
          <span className={clsx("tag", mode === "demo" ? "bg-factory-amber/20 text-factory-amber" : "bg-factory-neon/20 text-factory-neon")}>{mode === "demo" ? "Demo mode" : "Live mode"}</span>
        </div>
      </div>
      {mode === "demo" && (
        <div className="border-t border-factory-amber/30 bg-factory-amber/10 px-4 py-1 text-center text-xs text-factory-amber">
          DEMO MODE — all products, prices, sales, revenue and ad results shown are SIMULATED and are not real income. No external API is called.
        </div>
      )}
    </header>
  );
}
