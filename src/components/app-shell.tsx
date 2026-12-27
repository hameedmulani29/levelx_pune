"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CartDrawer } from "./cart-drawer";
import { ShoppingAssistant } from "./chat";
import { Footer } from "./footer";
import { Header } from "./header";
import { LocationPicker } from "./location-picker";
import { MobileNav } from "./mobile-nav";
import { useApp } from "./providers";

/**
 * Separates guest marketing pages (which render their own single navigation bar
 * and concise legal footer) from the authenticated/storefront application shell.
 * Drawers, LocationPicker, and ShoppingAssistant stay mounted globally so shared
 * state and triggers continue working seamlessly across transitions.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { userEmail, location } = useApp();

  const isGuestLanding =
    pathname === "/welcome" || (pathname === "/" && !userEmail && !location?.storeId);

  return (
    <>
      {!isGuestLanding && <Header />}
      <main
        id="main-content"
        className={`mx-auto w-full max-w-7xl flex-1 px-4 pt-6 sm:px-6 lg:px-8 ${
          isGuestLanding ? "pb-10" : "pb-24 md:pb-10"
        }`}
      >
        {children}
      </main>
      {!isGuestLanding && <Footer />}
      {!isGuestLanding && <MobileNav />}
      <CartDrawer />
      <LocationPicker />
      <ShoppingAssistant />
    </>
  );
}
