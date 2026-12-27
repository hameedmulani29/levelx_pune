"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const ITEMS: { href: string; label: string; icon: IconName; ai?: boolean }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/s", label: "Shop", icon: "shopping-bag" },
  { href: "/assistant", label: "AI", icon: "sparkles", ai: true },
  { href: "/budget", label: "Budget", icon: "wallet" },
  { href: "/account", label: "Profile", icon: "user" },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white/95 px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-sm md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-center">
        {ITEMS.map((item) => {
          const active = item.ai
            ? pathname.startsWith("/assistant")
            : item.href === "/"
              ? pathname === "/"
              : item.href === "/s"
                ? pathname === "/s" || pathname.startsWith("/cn/") || pathname.startsWith("/p/")
                : pathname.startsWith(item.href);

          return (
            <li key={item.label} className="flex justify-center">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] transition duration-150 ${
                  item.ai
                    ? active
                      ? "bg-lavender-50 font-bold text-lavender-700"
                      : "font-semibold text-lavender-700 hover:bg-lavender-50/60"
                    : active
                      ? "bg-mint font-bold text-deep"
                      : "font-semibold text-ink-muted hover:bg-surface-sunk hover:text-ink"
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
