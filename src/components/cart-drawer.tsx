"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PricedCart, ProductCard } from "@/lib/types";
import { Icon } from "./icons";
import { rupees, useApp, useCart } from "./providers";
import { ProductVisual } from "./product-visual";
import { Sheet } from "./sheet";
import { Button, Checkbox, EmptyState, Notice, ProgressBar, Skeleton, buttonClassName } from "./ui";

interface Substitute {
  card: ProductCard;
  reason: string;
}

const FREE_DELIVERY_THRESHOLD = 149;

export function CartDrawer() {
  const { panel, openPanel, location, userEmail, notify } = useApp();
  const cart = useCart();
  const router = useRouter();
  const [priced, setPriced] = useState<PricedCart | null>(null);
  const [loading, setLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [subs, setSubs] = useState<Record<number, Substitute[]>>({});
  const [budgetInfo, setBudgetInfo] = useState<{ configured: boolean; period: string; remaining: number } | null>(null);
  const fetchedSubsRef = useRef<Set<number>>(new Set());
  const open = panel === "cart";
  const lines = cart.items.map(({ variantId, qty }) => ({ variantId, qty }));
  const linesKey = JSON.stringify(lines);

  useEffect(() => {
    if (!open || !userEmail) return;
    fetch("/api/budget")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setBudgetInfo({ configured: Boolean(d.configured), period: d.period, remaining: Number(d.remaining) });
      })
      .catch(() => {});
  }, [open, userEmail]);

  const price = useCallback(async () => {
    if (!location?.storeId || cart.items.length === 0) {
      setPriced(null);
      setPriceError(null);
      return;
    }
    setLoading(true);
    setPriceError(null);
    try {
      const res = await fetch("/api/cart/price", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lines, tip: cart.tip, donate: cart.donate }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setPriceError(d.error ?? "Could not calculate cart total right now.");
      } else {
        setPriced(await res.json());
      }
    } catch {
      setPriceError("Network error while updating prices.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, cart.tip, cart.donate, location?.storeId]);

  useEffect(() => {
    if (open) price();
  }, [open, price]);

  // If the server capped a quantity (stock or per-order limit), adopt it so the cart matches the bill.
  useEffect(() => {
    if (!priced) return;
    for (const o of priced.outcomes) {
      if (o.status !== "capped") continue;
      const item = cart.items.find((i) => i.variantId === o.variantId);
      if (item && item.qty !== o.grantedQty) cart.setQty(item, o.grantedQty);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priced]);

  // Fetch smart substitutes once per unavailable variant.
  useEffect(() => {
    if (!priced) return;
    for (const id of priced.dropped) {
      if (fetchedSubsRef.current.has(id)) continue;
      fetchedSubsRef.current.add(id);
      fetch("/api/ai/substitutes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ variantId: id }),
      })
        .then((r) => (r.ok ? r.json() : { substitutes: [] }))
        .then((d) => setSubs((s) => ({ ...s, [id]: d.substitutes ?? [] })))
        .catch(() => setSubs((s) => ({ ...s, [id]: [] })));
    }
  }, [priced]);

  const bill = priced?.bill;
  const dropped = cart.items.filter((i) => priced?.dropped.includes(i.variantId));
  const freePct = bill ? Math.min(100, Math.round((bill.itemsTotal / FREE_DELIVERY_THRESHOLD) * 100)) : 0;

  return (
    <Sheet
      open={open}
      onClose={() => openPanel(null)}
      title="My Cart"
      subtitle={location?.etaMinutes ? `Express delivery in ${location.etaMinutes} mins` : undefined}
      footer={
        bill && bill.lines.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              openPanel(null);
              router.push("/checkout");
            }}
            className={buttonClassName("primary", "lg", "w-full justify-between px-4")}
          >
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[16px] font-extrabold tabular-nums">{rupees(bill.grandTotal)}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider opacity-90">Total to pay</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[14px] font-bold">
              Proceed to checkout <Icon name="chevron-right" className="h-4 w-4" />
            </span>
          </button>
        ) : null
      }
    >
      {!location?.storeId ? (
        <div className="p-4">
          <EmptyState
            icon="map-pin"
            title="Set your delivery location"
            description="We need your location to show live stock and prices from your nearest store."
            action={{ label: "Choose location", onClick: () => openPanel("location") }}
          />
        </div>
      ) : cart.items.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon="shopping-bag"
            title="Your cart is empty"
            description="Add fresh groceries, snacks, or daily essentials to get started."
            action={{ label: "Browse products", onClick: () => openPanel(null) }}
          />
        </div>
      ) : (
        <div className="space-y-3 p-3">
          {priceError && (
            <Notice tone="danger" className="text-[13px]">
              <span className="flex items-center justify-between gap-2">
                <span>{priceError}</span>
                <button type="button" onClick={price} className="shrink-0 font-bold underline">
                  Retry
                </button>
              </span>
            </Notice>
          )}

          {/* Free delivery progress bar */}
          {bill && !bill.deliveryFeeWaived && bill.itemsTotal > 0 && bill.itemsTotal < FREE_DELIVERY_THRESHOLD && (
            <div className="rounded-xl border border-brand-200 bg-mint/70 px-3.5 py-3 text-[12px] text-deep">
              <p className="font-medium">
                Add items worth <b>{rupees(FREE_DELIVERY_THRESHOLD - bill.itemsTotal)}</b> more for <b>FREE delivery</b>.
              </p>
              <ProgressBar value={freePct} label="Free delivery progress" size="sm" className="mt-2 bg-white/70" />
            </div>
          )}

          <section className="rounded-2xl border border-line bg-surface p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="text-[14px] font-bold text-ink">Delivery in {location.etaMinutes ?? "—"} minutes</p>
                <p className="text-[12px] text-ink-muted">
                  Shipment of {cart.count} item{cart.count > 1 ? "s" : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  cart.clear();
                  notify("Cart cleared");
                }}
                className="h-8 px-2 text-[12px] text-ink-muted hover:bg-danger-50 hover:text-danger"
              >
                Clear
              </Button>
            </div>

            {loading && !bill ? (
              <div className="space-y-3 py-2" role="status" aria-label="Updating cart">
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {(bill?.lines ?? []).map((l) => (
                  <li key={l.variantId} className="flex items-center gap-3 py-2.5">
                    <ProductVisual name={l.name} emoji={l.emoji} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{l.name}</p>
                      <p className="text-[11px] text-ink-muted">{l.unit}</p>
                      <p className="mt-0.5 text-[13px] font-bold tabular-nums text-ink">
                        {rupees(l.unitPrice)}{" "}
                        {l.mrp > l.unitPrice && (
                          <span className="text-[11px] font-normal text-ink-muted line-through">{rupees(l.mrp)}</span>
                        )}
                      </p>
                    </div>
                    <Stepper
                      qty={cart.qtyOf(l.variantId)}
                      name={l.name}
                      onChange={(q) =>
                        cart.setQty({ variantId: l.variantId, name: l.name, price: l.unitPrice, emoji: l.emoji, unit: l.unit }, q)
                      }
                    />
                  </li>
                ))}
              </ul>
            )}

            {priced?.outcomes.some((o) => o.status === "capped") && (
              <Notice tone="warning" className="mt-2.5 text-[12px]">
                Some quantities were adjusted to match available stock at this store.
              </Notice>
            )}
          </section>

          {dropped.length > 0 && (
            <section className="rounded-2xl border border-warning-200 bg-warning-50 p-4">
              <p className="mb-2.5 text-[14px] font-bold text-warning">Unavailable at this store</p>
              {dropped.map((d) => (
                <div key={d.variantId} className="mb-3 last:mb-0">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate font-semibold text-ink">
                      {d.name} <span className="text-[11px] font-normal text-ink-muted">{d.unit}</span>
                    </span>
                    <button
                      type="button"
                      className="min-h-8 shrink-0 px-1 text-[12px] font-bold text-danger hover:underline"
                      onClick={() => cart.setQty(d, 0)}
                    >
                      Remove
                    </button>
                  </div>
                  {(subs[d.variantId] ?? []).length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-eyebrow text-warning">Suggested replacements</p>
                      {subs[d.variantId].map((s) => (
                        <button
                          key={s.card.variantId}
                          type="button"
                          onClick={() => {
                            cart.setQty(d, 0);
                            cart.setQty(s.card, d.qty);
                            notify(`Swapped with ${s.card.name}`, "success");
                          }}
                          className="flex w-full items-center justify-between rounded-xl border border-warning-200 bg-white p-2.5 text-left text-[13px] transition hover:border-forest hover:ring-1 hover:ring-forest/30"
                        >
                          <span className="min-w-0 pr-2">
                            <span className="block truncate font-semibold text-ink">
                              {s.card.name} · {s.card.unit}
                            </span>
                            <span className="block text-[11px] text-ink-muted">{s.reason}</span>
                          </span>
                          <span className="shrink-0 rounded-lg bg-mint px-2.5 py-1 text-[11px] font-bold text-deep">
                            {rupees(s.card.price)} · Swap
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {bill && (
            <section className="rounded-2xl border border-line bg-surface p-4 text-[13px]">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[14px] font-bold text-ink">Bill details</h3>
                {loading && <span className="text-[11px] text-ink-muted">Updating…</span>}
              </div>
              <Row label="Items total" value={bill.itemsTotal} strike={bill.mrpTotal > bill.itemsTotal ? bill.mrpTotal : undefined} />
              <Row label="Delivery charge" value={bill.deliveryFee} note={bill.deliveryFeeWaived ? "FREE" : undefined} hint="Free above ₹149" />
              <Row label="Handling charge" value={bill.handlingFee} />
              {bill.smallCartFee > 0 && <Row label="Small cart charge" value={bill.smallCartFee} hint="Add items worth ₹99+ to remove" />}
              {bill.surgeFee > 0 && <Row label="High demand surge" value={bill.surgeFee} hint="Waived above ₹499" />}
              {bill.tip > 0 && <Row label="Delivery partner tip" value={bill.tip} />}
              {bill.donation > 0 && <Row label="Feeding donation" value={bill.donation} />}
              <div className="mt-2.5 flex justify-between border-t border-line pt-2.5 text-[15px] font-bold text-ink">
                <span>Grand total</span>
                <span className="tabular-nums">{rupees(bill.grandTotal)}</span>
              </div>
              {bill.savings > 0 && (
                <p className="mt-2.5 rounded-xl bg-success-50 p-2.5 text-center text-[12px] font-bold text-deep">
                  You save {rupees(bill.savings)} on this order
                </p>
              )}
              {budgetInfo?.configured && (
                <p
                  className={`mt-2 rounded-xl border p-2.5 text-center text-[12px] font-bold ${
                    bill.grandTotal <= budgetInfo.remaining
                      ? "border-brand-200 bg-mint text-deep"
                      : "border-warning-200 bg-warning-50 text-warning"
                  }`}
                >
                  {bill.grandTotal <= budgetInfo.remaining
                    ? `Fits your ${budgetInfo.period} budget (₹${Math.round(budgetInfo.remaining - bill.grandTotal)} left after this)`
                    : `₹${Math.round(bill.grandTotal - budgetInfo.remaining)} over your remaining ${budgetInfo.period} budget`}
                </p>
              )}
            </section>
          )}

          <section className="rounded-2xl border border-line bg-surface p-4 text-[13px]">
            <h3 className="text-[14px] font-bold text-ink">Tip your delivery partner</h3>
            <p className="mb-2.5 text-[12px] text-ink-muted">100% of your tip goes directly to your rider.</p>
            <div className="flex flex-wrap gap-2">
              {[20, 30, 50].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => cart.setTip(cart.tip === t ? 0 : t)}
                  aria-pressed={cart.tip === t}
                  className={`min-h-9 rounded-xl border px-4 text-[12px] font-bold transition duration-[var(--duration-fast)] ${
                    cart.tip === t
                      ? "border-forest bg-mint text-deep"
                      : "border-line bg-white text-ink hover:border-forest/40"
                  }`}
                >
                  ₹{t}
                </button>
              ))}
            </div>
            <div className="mt-3 border-t border-line pt-2">
              <Checkbox
                checked={cart.donate}
                onChange={(e) => cart.setDonate(e.target.checked)}
                label={<span className="text-[12px] font-medium text-ink">Donate ₹1 to Feeding India meals charity</span>}
                className="w-full justify-between"
              />
            </div>
          </section>
          <p className="px-1 text-center text-[11px] text-ink-muted">Orders can be cancelled anytime before packing begins.</p>
        </div>
      )}
    </Sheet>
  );
}

function Row({ label, value, note, hint, strike }: { label: string; value: number; note?: string; hint?: string; strike?: number }) {
  return (
    <div className="flex justify-between py-1" title={hint}>
      <span className="text-ink-secondary">{label}</span>
      <span className="font-medium tabular-nums text-ink">
        {strike != null && <span className="mr-1.5 font-normal text-ink-muted line-through">{rupees(strike)}</span>}
        {note ? <span className="font-bold text-forest">{note}</span> : rupees(value)}
      </span>
    </div>
  );
}

function Stepper({ qty, name, onChange }: { qty: number; name: string; onChange: (q: number) => void }) {
  return (
    <div className="flex h-9 shrink-0 items-center rounded-lg bg-forest px-0.5 text-[12px] font-bold text-white shadow-xs">
      <button
        type="button"
        className="flex h-full items-center rounded-md px-2 transition hover:bg-white/15"
        onClick={() => onChange(qty - 1)}
        aria-label={`Remove one ${name}`}
      >
        <Icon name="minus" className="h-3.5 w-3.5" />
      </button>
      <span className="w-5 text-center tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        className="flex h-full items-center rounded-md px-2 transition hover:bg-white/15"
        onClick={() => onChange(qty + 1)}
        aria-label={`Add one ${name}`}
      >
        <Icon name="plus" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
