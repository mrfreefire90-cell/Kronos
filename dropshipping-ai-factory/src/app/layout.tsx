import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { currentUser } from "@/lib/auth/server";
import { authPolicy } from "@/lib/auth/session";
import { getMode } from "@/lib/config";

export const metadata: Metadata = {
  title: "Dropshipping AI Factory",
  description: "Multi-agent ecommerce automation with human approval and financial guardrails.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#07090c" };

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body className="min-h-screen">
        <Nav mode={getMode()} user={user?.sub ?? null} authPolicy={authPolicy()} />
        {children}
      </body>
    </html>
  );
}
