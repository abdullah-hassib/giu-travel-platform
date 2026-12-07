import type { Metadata } from "next";
import { SessionProvider } from "@/lib/auth/session-provider";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "GIU Travel | Make room for your next journey", template: "%s | GIU Travel" },
  description: "A considered home for your flights, stays and travel plans.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><SessionProvider><AppShell>{children}</AppShell></SessionProvider></body></html>;
}
