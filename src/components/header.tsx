"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { Icon } from "./icons";
import { NotificationBell } from "./notification-bell";
import { rupees, useApp, useCart } from "./providers";
import { BrandMark } from "./ui";

const DESKTOP_NAV = [
  { href: "/", label: "Home" },
  { href: "/s", label: "Shop" },
  { href: "/budget", label: "My Budget" },
  { href: "/restock", label: "Restock" },
  { href: "/orders", label: "Orders" },
];

export function Header() {
  const pathname = usePathname();
  const { location, openPanel, userEmail } = useApp();
  const { count, approxTotal } = useCart();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
        <Link href="/" className="shrink-0 transition duration-150 hover:opacity-90" aria-label={`${APP_NAME} home`}>
          <span className="hidden sm:inline-flex">
            <BrandMark size="md" />
          </span>
          <span className="inline-flex sm:hidden">
            <BrandMark size="md" showWordmark={false} />
          </span>
        </Link>

        <div className="hidden h-7 w-px bg-line sm:block" aria-hidden />

        <button
          type="button"
          onClick={() => openPanel("location")}
          className="hidden min-w-0 shrink-0 flex-col items-start rounded-xl px-2.5 py-1.5 text-left transition duration-150 hover:bg-surface-sunk sm:flex sm:w-44 lg:w-52"
          aria-label="Change delivery location"
        >
          <span className="flex items-center gap-1.5 text-[12px] font-extrabold text-deep">
            {location?.etaMinutes ? (
              <>
                <span className="h-2 w-2 rounded-full bg-lime ring-2 ring-forest/20" aria-hidden />
                In {location.etaMinutes} mins
              </>
            ) : (
              "Set location"
            )}
          </span>
          <span className="flex w-full items-center gap-1 truncate text-[12px] text-ink-muted">
            <span className="truncate">{location?.label ?? "Choose address"}</span>
            <Icon name="chevron-down" className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          </span>
        </button>

        <Suspense fallback={<div className="flex-1" />}>
          <SearchBox />
        </Suspense>

        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary navigation">
          {DESKTOP_NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-xl px-2.5 py-2 text-[13px] font-bold transition duration-150 ${
                  active ? "bg-mint text-deep" : "text-ink-secondary hover:bg-surface-sunk hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/assistant"
          aria-current={pathname.startsWith("/assistant") ? "page" : undefined}
          className={`hidden h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-bold transition duration-[var(--duration-fast)] md:inline-flex ${
            pathname.startsWith("/assistant")
              ? "border-lavender bg-lavender-200/50 text-lavender-700"
              : "border-lavender-200 bg-lavender-50 text-lavender-700 hover:border-lavender hover:bg-lavender-200/40"
          }`}
          title={`Open ${APP_NAME} AI Assistant`}
        >
          <Icon name="sparkles" className="h-4 w-4 text-lavender-700" />
          <span>AI Assistant</span>
        </Link>

        <NotificationBell />

        <Link
          href={userEmail ? "/account" : "/login"}
          aria-label={userEmail ? "Profile & settings" : "Log in"}
          className={`hidden h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold transition duration-[var(--duration-fast)] md:inline-flex ${
            pathname.startsWith("/account")
              ? "bg-mint text-deep"
              : "text-ink-secondary hover:bg-surface-sunk hover:text-ink"
          }`}
        >
          <Icon name="user" className="h-4 w-4 text-ink-muted" />
          <span>{userEmail ? "Profile" : "Log in"}</span>
        </Link>

        <button
          type="button"
          onClick={() => openPanel("cart")}
          className={`flex h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-[13px] font-bold transition duration-150 ${
            count
              ? "bg-forest text-white shadow-xs hover:bg-deep"
              : "border border-line bg-surface-sunk text-ink hover:border-forest/40 hover:bg-mint"
          }`}
          aria-label={count ? `Open cart, ${count} items` : "Open cart"}
        >
          <Icon name="shopping-bag" className="h-4 w-4 shrink-0" />
          {count ? (
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[10px] font-semibold opacity-90">
                {count} item{count > 1 ? "s" : ""}
              </span>
              <span className="text-[12px] font-extrabold tabular-nums">{rupees(Math.round(approxTotal))}</span>
            </span>
          ) : (
            <span className="hidden sm:inline">Cart</span>
          )}
        </button>
      </div>

      {/* Tablet primary navigation strip (bridges 768px–1279px dead zone) */}
      <nav
        aria-label="Tablet primary navigation"
        className="hidden border-t border-line bg-canvas/70 px-4 py-1.5 sm:px-6 md:flex lg:px-8 xl:hidden"
      >
        <div className="mx-auto flex w-full max-w-7xl items-center gap-1 overflow-x-auto">
          {DESKTOP_NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-[13px] font-bold transition duration-150 ${
                  active ? "bg-mint text-deep" : "text-ink-secondary hover:bg-surface-sunk hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile compact location bar */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-canvas/80 px-4 py-1.5 sm:hidden">
        <button type="button" onClick={() => openPanel("location")} className="flex min-w-0 items-center gap-1.5 text-left text-[12px]">
          <Icon name="map-pin" className="h-3.5 w-3.5 shrink-0 text-forest" />
          <span className="truncate font-bold text-deep">
            {location?.etaMinutes ? `${location.etaMinutes} mins` : "Set location"}
          </span>
          <span className="truncate text-ink-muted">· {location?.label ?? "Choose address"}</span>
          <Icon name="chevron-down" className="h-3 w-3 shrink-0 text-ink-muted" />
        </button>
        <Link href="/restock" className="shrink-0 py-0.5 text-[12px] font-bold text-forest">
          Restock
        </Link>
      </div>
    </header>
  );
}

function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQ(params.get("q") ?? "");
  }, [params]);

  useEffect(() => {
    setActiveIndex(-1);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?suggest=${encodeURIComponent(q.trim())}`);
        if (res.ok) {
          const d = await res.json();
          setSuggestions(Array.isArray(d.suggestions) ? d.suggestions : []);
        }
      } catch {
        setSuggestions([]);
      }
    }, 180);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q]);

  const go = (term: string) => {
    if (!term.trim()) return;
    setOpen(false);
    setActiveIndex(-1);
    router.push(`/s?q=${encodeURIComponent(term.trim())}`);
  };

  const showList = open && suggestions.length > 0;
  const activeOptionId = showList && activeIndex >= 0 ? `search-suggestion-${activeIndex}` : undefined;

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (showList && activeIndex >= 0 && suggestions[activeIndex]) {
          go(suggestions[activeIndex]);
        } else {
          go(q);
        }
      }}
    >
      <div className="relative flex items-center">
        <Icon name="search" className="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-muted" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => { setOpen(false); setActiveIndex(-1); }, 160)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            } else if (e.key === "ArrowDown" && suggestions.length > 0) {
              e.preventDefault();
              setOpen(true);
              setActiveIndex((prev) => (prev + 1) % suggestions.length);
            } else if (e.key === "ArrowUp" && suggestions.length > 0) {
              e.preventDefault();
              setOpen(true);
              setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
            }
          }}
          placeholder="Search"
          className="h-11 w-full rounded-xl border border-line bg-surface-sunk pl-10 pr-10 text-[14px] text-ink placeholder:text-ink-subtle outline-none transition duration-150 focus:border-forest focus:bg-white focus:ring-2 focus:ring-forest/15"
          aria-label="Search products"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-haspopup="listbox"
          aria-controls="search-suggestions"
          aria-activedescendant={activeOptionId}
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setSuggestions([]);
              setActiveIndex(-1);
            }}
            aria-label="Clear search"
            className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted transition hover:bg-line hover:text-ink"
          >
            <Icon name="x" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showList && (
        <ul
          id="search-suggestions"
          role="listbox"
          className="animate-fade-in absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-2xl border border-line bg-white py-1 shadow-[var(--shadow-card-hover)]"
        >
          {suggestions.map((s, idx) => {
            const selected = idx === activeIndex;
            return (
              <li
                key={s}
                id={`search-suggestion-${idx}`}
                role="option"
                aria-selected={selected}
              >
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    go(s);
                  }}
                  className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[14px] text-ink transition ${
                    selected ? "bg-mint font-semibold text-deep" : "hover:bg-mint"
                  }`}
                >
                  <Icon name="search" className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  <span className="truncate">{s}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}

