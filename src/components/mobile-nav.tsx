"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { useApp } from "./providers";

const ITEMS: { href: string; label: string; icon: IconName; action?: "chat" }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/s", label: "Shop", icon: "shopping-bag" },
  { href: "#ai", label: "AI", icon: "sparkles", action: "chat" },
  { href: "/budget", label: "Budget", icon: "wallet" },
  { href: "/account", label: "Profile", icon: "user" },
];

export function MobileNav() {
  const pathname = usePathname();
  const { openPanel, panel } = useApp();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white/95 px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-sm md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-center">
        {ITEMS.map((item) => {
          const isAi = item.action === "chat";
          const active = isAi
            ? panel === "chat"
            : item.href === "/"
              ? pathname === "/"
              : item.href === "/s"
                ? pathname === "/s" || pathname.startsWith("/cn/") || pathname.startsWith("/p/")
                : pathname.startsWith(item.href);

          if (isAi) {
            return (
              <li key={item.label} className="flex justify-center">
                <button
                  type="button"
                  onClick={() => openPanel("chat")}
                  aria-label="Open AI Assistant"
                  aria-pressed={active}
                  className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition duration-150 ${
                    active ? "bg-lavender-50 text-lavender-700" : "text-lavender-700 hover:bg-lavender-50/60"
                  }`}
                >
                  <Icon name={item.icon} className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          }

          return (
            <li key={item.label} className="flex justify-center">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] transition duration-150 ${
                  active ? "bg-mint font-bold text-deep" : "font-semibold text-ink-muted hover:bg-surface-sunk hover:text-ink"
                }`}
              >
                <Icon name={item.icon} className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

