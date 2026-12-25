"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { ProductVisual } from "@/components/product-visual";
import { rupees, useApp, useCart } from "@/components/providers";
import { Badge, Button, EmptyState, Input, Notice, Select } from "@/components/ui";
import { PRESET_LOCATIONS } from "@/lib/config";
import type { Bill, PricedCart } from "@/lib/types";

interface Address {
  id: number;
  label: string;
  line1: string;
  area: string;
  lat: number;
  lng: number;
}

type Step = "address" | "pay";
const METHODS = [
  { id: "UPI", label: "UPI", sub: "Google Pay, PhonePe, Paytm" },
  { id: "Card", label: "Credit / Debit Card", sub: "Visa, Mastercard, RuPay" },
  { id: "Netbanking", label: "Netbanking", sub: "All major Indian banks" },
  { id: "Cash", label: "Cash on Delivery", sub: "Pay at your doorstep" },
] as const;

export default function CheckoutPage() {
  const router = useRouter();
  const { userEmail, setLocation, notify } = useApp();
  const cart = useCart();
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [step, setStep] = useState<Step>("address");
  const [session, setSession] = useState<{ sessionId: string; amount: number; bill: Bill; etaMinutes: number } | null>(null);
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"] | null>("UPI");
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState<PricedCart | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userEmail) return;
    fetch("/api/addresses")
      .then((r) => (r.ok ? r.json() : { addresses: [] }))
      .then((d) => {
        const list = (d.addresses ?? []) as Address[];
        setAddresses(list);
        if (list.length > 0 && addressId === null) setAddressId(list[0].id);
      })
      .catch(() => setAddresses([]));
  }, [userEmail, addressId]);

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="lock"
          title="Sign in to checkout"
          description="Log in with your email to choose a delivery address and place your order."
          action={{ label: "Log in / Sign up", href: "/login?next=/checkout" }}
        />
      </div>
    );
  }

  if (cart.items.length === 0 && !session) {
    return (
      <div className="py-10">
        <EmptyState
          icon="shopping-bag"
          title="Your cart is empty"
          description="Add a few items before heading to checkout."
          action={{ label: "Browse groceries", href: "/" }}
        />
      </div>
    );
  }

  async function openSession(id: number) {
    setBusy(true);
    setError(null);
    setChanged(null);
    try {
      const addr = addresses?.find((a) => a.id === id);
      if (addr) await setLocation({ lat: addr.lat, lng: addr.lng, label: `${addr.label} - ${addr.line1}`, addressId: addr.id }).catch(() => {});
      const res = await fetch("/api/checkout/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          addressId: id,
          lines: cart.items.map(({ variantId, qty }) => ({ variantId, qty })),
          tip: cart.tip,
          donate: cart.donate,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSession(data);
        setStep("pay");
      } else if (data.code === "cart_changed") {
        setChanged(data.priced);
      } else {
        setError(data.error ?? "Unable to proceed to payment.");
      }
    } catch {
      setError("Network error while checking your cart. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function acceptChanges() {
    if (!changed) return;
    const known = new Map(
      changed.bill.lines.map((l) => [l.variantId, { name: l.name, price: l.unitPrice, emoji: l.emoji, unit: l.unit }]),
    );
    cart.replaceLines(changed.bill.lines.map((l) => ({ variantId: l.variantId, qty: l.qty })), known);
    setChanged(null);
    notify("Cart updated for this store's stock", "success");
  }

  async function pay(outcome: "success" | "fail") {
    if (!session || !method) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: session.sessionId, method, outcome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Payment could not be completed.");
        return;
      }
      cart.clear();
      notify("Order placed successfully!", "success");
      router.push(`/orders/${data.orderId}`);
    } catch {
      setError("Network error during payment. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const bill = session?.bill;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/" className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink-muted transition hover:text-forest">
            <Icon name="arrow-right" className="h-3.5 w-3.5 rotate-180" />
            Continue shopping
          </Link>
          <h1 className="text-page-title mt-1 text-deep">Checkout</h1>
        </div>
        <ol className="flex items-center gap-2 text-[12px] font-bold" aria-label="Checkout progress">
          <li className={`rounded-lg px-3 py-1.5 ${step === "address" ? "bg-forest text-white" : "bg-mint text-deep"}`}>
            1. Address
          </li>
          <li className="text-line-strong" aria-hidden>
            —
          </li>
          <li className={`rounded-lg px-3 py-1.5 ${step === "pay" ? "bg-forest text-white" : "border border-line bg-white text-ink-muted"}`}>
            2. Payment
          </li>
        </ol>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {step === "address" ? (
            <section className="rounded-2xl border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
              <fieldset>
                <legend className="mb-4 text-lg font-bold text-ink">Select delivery address</legend>
                {addresses === null ? (
                  <div className="space-y-2.5">
                    <div className="skeleton h-16 rounded-xl" />
                    <div className="skeleton h-16 rounded-xl" />
                  </div>
                ) : addresses.length === 0 ? (
                  <p className="mb-3 rounded-xl border border-dashed border-line-strong bg-canvas p-4 text-sm text-ink-muted">
                    No saved addresses yet. Add your first delivery address below.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {addresses.map((a) => (
                      <li key={a.id}>
                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                            addressId === a.id
                              ? "border-brand bg-brand-50/70 ring-1 ring-brand/20"
                              : "border-line hover:border-brand/40"
                          }`}
                        >
                          <input
                            type="radio"
                            name="addr"
                            className="mt-1 h-4 w-4 accent-brand"
                            checked={addressId === a.id}
                            onChange={() => setAddressId(a.id)}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink">{a.label}</p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {a.line1}
                              {a.area ? `, ${a.area}` : ""}
                            </p>
                          </div>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>

              <NewAddress
                onSaved={(a) => {
                  setAddresses((prev) => [a, ...(prev ?? [])]);
                  setAddressId(a.id);
                  notify("Address saved", "success");
                }}
              />

              {changed && (
                <Notice tone="warning" className="mt-4">
                  <p className="font-bold">Stock differs at this address&apos;s nearest store</p>
                  <p className="mt-1 text-xs">
                    {changed.bill.lines.length} item(s) are available there for {rupees(changed.bill.grandTotal)}. Confirm to update your cart.
                  </p>
                  <button
                    type="button"
                    onClick={acceptChanges}
                    className="mt-3 h-9 rounded-lg bg-warning-solid px-3.5 text-xs font-bold text-white transition hover:opacity-90"
                  >
                    Accept updated cart
                  </button>
                </Notice>
              )}

              <Button
                type="button"
                disabled={!addressId}
                loading={busy}
                onClick={() => addressId && openSession(addressId)}
                className="mt-5 w-full"
              >
                {busy ? "Verifying stock & prices…" : "Continue to payment"}
              </Button>
            </section>
          ) : (
            <section className="rounded-2xl border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
              <button
                type="button"
                onClick={() => setStep("address")}
                className="mb-3 inline-flex min-h-8 items-center text-xs font-semibold text-ink-muted hover:text-forest"
              >
                ← Change delivery address
              </button>
              <fieldset>
                <legend className="mb-4 text-lg font-bold text-ink">Select payment method</legend>
                <div className="space-y-2.5">
                  {METHODS.map((m) => (
                    <label
                      key={m.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${
                        method === m.id
                          ? "border-brand bg-brand-50/70 ring-1 ring-brand/20"
                          : "border-line hover:border-brand/40"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pm"
                        className="h-4 w-4 accent-brand"
                        checked={method === m.id}
                        onChange={() => setMethod(m.id)}
                      />
                      <div>
                        <p className="text-sm font-bold text-ink">{m.label}</p>
                        <p className="text-xs text-ink-muted">{m.sub}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-200 bg-sun-50 p-3 text-xs font-medium text-sun-700">
                <Badge tone="sun">Demo</Badge>
                <span>Test payment environment — no real payment is charged.</span>
              </div>
              <Button
                type="button"
                disabled={!method}
                loading={busy}
                onClick={() => pay("success")}
                className="mt-4 w-full"
              >
                {busy ? "Placing order…" : `Pay ${rupees(session?.amount ?? 0)}`}
              </Button>
              <button
                type="button"
                disabled={!method || busy}
                onClick={() => pay("fail")}
                className="mt-2.5 min-h-9 w-full text-center text-xs font-medium text-ink-muted underline transition hover:text-danger disabled:opacity-50"
              >
                Simulate a failed payment
              </button>
            </section>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
        </div>

        <aside className="h-fit rounded-2xl border border-line bg-white p-5 text-sm shadow-[var(--shadow-card)] md:sticky md:top-24">
          <h2 className="mb-3 text-base font-bold text-ink">Order summary</h2>
          {bill ? (
            <>
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {bill.lines.map((l) => (
                  <div key={l.variantId} className="flex items-center justify-between gap-2 text-[13px]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProductVisual name={l.name} emoji={l.emoji} size="sm" />
                      <span className="min-w-0 text-ink">
                        <span className="font-medium">{l.qty} × {l.name}</span>{" "}
                        <span className="text-xs text-ink-muted">{l.unit}</span>
                      </span>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">{rupees(l.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px] text-ink-secondary">
                <Line k="Items total" v={bill.itemsTotal} />
                <Line k="Delivery fee" v={bill.deliveryFee} freeLabel="FREE" />
                <Line k="Handling fee" v={bill.handlingFee} />
                {bill.smallCartFee > 0 && <Line k="Small cart fee" v={bill.smallCartFee} />}
                {bill.surgeFee > 0 && <Line k="Surge fee" v={bill.surgeFee} />}
                {bill.tip > 0 && <Line k="Delivery partner tip" v={bill.tip} />}
                {bill.donation > 0 && <Line k="Feeding donation" v={bill.donation} />}
              </div>
              <div className="mt-3 flex justify-between border-t border-line pt-3 text-base font-bold text-ink">
                <span>To pay</span>
                <span className="tabular-nums">{rupees(session.amount)}</span>
              </div>
              {bill.savings > 0 && (
                <p className="mt-2.5 rounded-xl bg-success-50 p-2 text-center text-xs font-bold text-brand-700">
                  Saving {rupees(bill.savings)} on this order
                </p>
              )}
              <p className="mt-3 text-xs text-ink-muted">Estimated arrival: ~{session.etaMinutes} minutes.</p>
            </>
          ) : (
            <>
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {cart.items.map((i) => (
                  <div key={i.variantId} className="flex items-center justify-between gap-2 text-[13px]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProductVisual name={i.name} emoji={i.emoji} size="sm" />
                      <span className="min-w-0 text-ink">
                        {i.qty} × {i.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">{rupees(i.qty * i.price)}</span>
                  </div>
                ))}
              </div>
              {(cart.tip > 0 || cart.donate) && (
                <div className="mt-3 space-y-1 border-t border-line pt-2.5 text-xs text-ink-secondary">
                  {cart.tip > 0 && <Line k="Rider tip (selected)" v={cart.tip} />}
                  {cart.donate && <Line k="Charity donation" v={1} />}
                </div>
              )}
              <p className="mt-3 rounded-xl border border-line bg-canvas p-2.5 text-xs text-ink-muted">
                Exact stock, delivery fee, and final total are confirmed once you select an address.
              </p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function NewAddress({ onSaved }: { onSaved: (a: Address) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ label: "Home", line1: "", area: PRESET_LOCATIONS[0].label as string });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const preset = PRESET_LOCATIONS.find((p) => p.label === form.area) ?? PRESET_LOCATIONS[0];
    const jitter = () => (Math.random() - 0.5) * 0.004;
    try {
      const res = await fetch("/api/addresses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, lat: preset.lat + jitter(), lng: preset.lng + jitter() }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error ?? "Could not save address.");
      onSaved(data.address);
      setForm({ label: "Home", line1: "", area: PRESET_LOCATIONS[0].label as string });
      setOpen(false);
    } catch {
      setError("Network error while saving address.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 inline-flex min-h-9 items-center gap-1.5 text-sm font-bold text-forest hover:underline">
        <Icon name="map-pin" className="h-4 w-4" />
        Add a new address
      </button>
    );
  }
  return (
    <form onSubmit={save} className="mt-4 space-y-3 rounded-xl border border-line bg-canvas/70 p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-bold text-ink">New delivery address</span>
        <button type="button" onClick={() => setOpen(false)} className="min-h-8 px-1 text-xs font-semibold text-ink-muted hover:text-ink">
          Cancel
        </button>
      </div>
      <div className="flex gap-2">
        {["Home", "Work", "Other"].map((l) => (
          <button
            type="button"
            key={l}
            onClick={() => setForm({ ...form, label: l })}
            aria-pressed={form.label === l}
            className={`min-h-9 rounded-full border px-4 text-xs font-bold transition ${
              form.label === l ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white text-ink"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      <Input
        required
        minLength={3}
        value={form.line1}
        onChange={(e) => setForm({ ...form, line1: e.target.value })}
        placeholder="Flat / house no., building, street"
        aria-label="Street address"
      />
      <Select
        value={form.area}
        onChange={(e) => setForm({ ...form, area: e.target.value })}
        aria-label="Area"
      >
        {PRESET_LOCATIONS.map((p) => (
          <option key={p.label}>{p.label}</option>
        ))}
      </Select>
      {error && <p role="alert" className="text-xs font-semibold text-danger">{error}</p>}
      <Button type="submit" loading={saving} className="w-full">
        {saving ? "Saving…" : "Save address"}
      </Button>
    </form>
  );
}

const Line = ({ k, v, freeLabel }: { k: string; v: number; freeLabel?: string }) => (
  <div className="flex justify-between">
    <span>{k}</span>
    <span className={`tabular-nums ${v === 0 && freeLabel ? "font-bold text-brand-700" : "font-medium text-ink"}`}>
      {v === 0 && freeLabel ? freeLabel : rupees(v)}
    </span>
  </div>
);
