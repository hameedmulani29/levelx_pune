import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";
import { aiEnabled } from "@/lib/ai/model";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — ${APP_TAGLINE}`,
  description: "Gen Z goal-based AI grocery and lifestyle companion. Set goals, manage your budget, shop smarter, and restock on time.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#245c3a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [location, user] = await Promise.all([getLocation(), currentUser().catch(() => null)]);
  return (
    <html lang="en" className={manrope.variable}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Providers initialLocation={location} aiEnabled={aiEnabled()} userEmail={user?.email ?? null}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
