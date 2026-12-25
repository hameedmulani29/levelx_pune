"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CartLine, DeliveryLocation, ProductCard } from "@/lib/types";

interface CartItem extends CartLine {
  name: string;
  price: number;
  emoji: string;
  unit: string;
}

interface CartCtx {
  items: CartItem[];
  count: number;
  approxTotal: number;
  tip: number;
  donate: boolean;
  setTip: (tip: number) => void;
  setDonate: (donate: boolean) => void;
  qtyOf: (variantId: number) => number;
  setQty: (card: Pick<ProductCard, "variantId" | "name" | "price" | "emoji" | "unit">, qty: number) => void;
  replaceLines: (lines: CartLine[], known?: Map<number, Omit<CartItem, "variantId" | "qty">>) => void;
  clear: () => void;
}

const CART_KEY = "tz_cart_v1";
const EXTRAS_KEY = "tz_cart_extras_v1";
const CartContext = createContext<CartCtx | null>(null);

function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [tip, setTipState] = useState(0);
  const [donate, setDonateState] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const extras = localStorage.getItem(EXTRAS_KEY);
      if (extras) {
        const parsed = JSON.parse(extras);
        if (typeof parsed?.tip === "number" && parsed.tip >= 0) setTipState(parsed.tip);
        if (typeof parsed?.donate === "boolean") setDonateState(parsed.donate);
      }
    } catch {}
  }, []);

  const persist = useCallback((next: CartItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const persistExtras = useCallback((nextTip: number, nextDonate: boolean) => {
    try {
      localStorage.setItem(EXTRAS_KEY, JSON.stringify({ tip: nextTip, donate: nextDonate }));
    } catch {}
  }, []);

  const setTip = useCallback(
    (next: number) => {
      const safe = Math.max(0, Math.min(3000, Math.round(next)));
      setTipState(safe);
      persistExtras(safe, donate);
    },
    [donate, persistExtras],
  );

  const setDonate = useCallback(
    (next: boolean) => {
      setDonateState(next);
      persistExtras(tip, next);
    },
    [tip, persistExtras],
  );

  const clear = useCallback(() => {
    persist([]);
    setTipState(0);
    setDonateState(false);
    persistExtras(0, false);
  }, [persist, persistExtras]);

  const value = useMemo<CartCtx>(
    () => ({
      items,
      count: items.reduce((a, i) => a + i.qty, 0),
      approxTotal: items.reduce((a, i) => a + i.qty * i.price, 0),
      tip,
      donate,
      setTip,
      setDonate,
      qtyOf: (id) => items.find((i) => i.variantId === id)?.qty ?? 0,
      setQty: (card, qty) => {
        const rest = items.filter((i) => i.variantId !== card.variantId);
        const existing = items.find((i) => i.variantId === card.variantId);
        if (qty <= 0) return persist(rest);
        const item = { variantId: card.variantId, qty, name: card.name, price: card.price, emoji: card.emoji, unit: card.unit };
        persist(existing ? items.map((i) => (i.variantId === card.variantId ? item : i)) : [...items, item]);
      },
      replaceLines: (lines, known) => {
        const old = new Map(items.map((i) => [i.variantId, i]));
        persist(
          lines
            .filter((l) => l.qty > 0)
            .map((l) => {
              const snap = known?.get(l.variantId) ?? old.get(l.variantId);
              return { variantId: l.variantId, qty: l.qty, name: snap?.name ?? "Item", price: snap?.price ?? 0, emoji: snap?.emoji ?? "🛒", unit: snap?.unit ?? "" };
            }),
        );
      },
      clear,
    }),
    [items, tip, donate, setTip, setDonate, persist, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const c = useContext(CartContext);
  if (!c) throw new Error("useCart outside provider");
  return c;
}

interface ToastItem {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

interface AppCtx {
  location: DeliveryLocation | null;
  setLocation: (input: { lat: number; lng: number; label: string; addressId?: number | null }) => Promise<{ serviceable: boolean }>;
  aiEnabled: boolean;
  userEmail: string | null;
  panel: "cart" | "chat" | "location" | null;
  openPanel: (p: AppCtx["panel"]) => void;
  pendingPrompt: string | null;
  setPendingPrompt: (p: string | null) => void;
  notify: (message: string, tone?: ToastItem["tone"]) => void;
}

const AppContext = createContext<AppCtx | null>(null);

export function Providers({
  children,
  initialLocation,
  aiEnabled,
  userEmail,
}: {
  children: ReactNode;
  initialLocation: DeliveryLocation | null;
  aiEnabled: boolean;
  userEmail: string | null;
}) {
  const router = useRouter();
  const [location, setLoc] = useState(initialLocation);
  const [panel, setPanel] = useState<AppCtx["panel"]>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => setLoc(initialLocation), [initialLocation]);

  const notify = useCallback((message: string, tone: ToastItem["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const setLocation = useCallback<AppCtx["setLocation"]>(
    async (input) => {
      const res = await fetch("/api/location", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not set location");
      setLoc(data.location);
      router.refresh();
      return { serviceable: data.serviceable };
    },
    [router],
  );

  return (
    <AppContext.Provider value={{ location, setLocation, aiEnabled, userEmail, panel, openPanel: setPanel, pendingPrompt, setPendingPrompt, notify }}>
      <CartProvider>
        {children}
        {toasts.length > 0 && (
          <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 sm:bottom-6" aria-live="polite">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`animate-toast-in rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg ${
                  t.tone === "error"
                    ? "bg-danger text-white"
                    : t.tone === "success"
                      ? "bg-brand-700 text-white"
                      : "bg-secondary text-white"
                }`}
              >
                {t.message}
              </div>
            ))}
          </div>
        )}
      </CartProvider>
    </AppContext.Provider>
  );
}

export function useApp() {
  const c = useContext(AppContext);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

export const rupees = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
