import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { getMode } from "@/lib/config";

export const metadata: Metadata = {
  title: "Dropshipping AI Factory",
  description: "Multi-agent ecommerce automation with human approval and financial guardrails.",
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <Nav mode={getMode()} />
        {children}
      </body>
    </html>
  );
}
