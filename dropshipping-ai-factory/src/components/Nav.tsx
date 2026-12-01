"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const LINKS = [
  { href: "/", label: "Factory" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/tasks", label: "Tasks & Approvals" },
  { href: "/settings", label: "Settings" },
];

export function Nav({ mode }: { mode: "demo" | "live" }) {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-factory-line bg-factory-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-6 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-2 font-mono text-sm font-bold tracking-widest text-factory-neon">
          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-factory-neon shadow-[0_0_12px_#39ff88]" />
          DROPSHIPPING AI FACTORY
        </Link>
        <nav className="flex gap-1">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={clsx("rounded-md px-3 py-1 text-sm", path === l.href ? "bg-factory-neon/15 text-factory-neon" : "text-slate-400 hover:text-slate-100")}>
              {l.label}
            </Link>
          ))}
        </nav>
        <span className={clsx("tag ml-auto", mode === "demo" ? "bg-factory-amber/20 text-factory-amber" : "bg-factory-neon/20 text-factory-neon")}>
          {mode === "demo" ? "Demo mode" : "Live mode"}
        </span>
      </div>
      {mode === "demo" && (
        <div className="border-t border-factory-amber/30 bg-factory-amber/10 px-4 py-1 text-center text-xs text-factory-amber">
          DEMO MODE — all products, prices, sales, revenue and ad results shown are SIMULATED and are not real income. No external API is called.
        </div>
      )}
    </header>
  );
}
