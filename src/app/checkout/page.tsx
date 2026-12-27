"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { ProductVisual } from "@/components/product-visual";
import { rupees, useApp, useCart } from "@/components/providers";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Notice,
  PageHeader,
  SectionCard,
  Select,
  Skeleton,
} from "@/components/ui";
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
    <div className="mx-auto max-w-5xl space-y-5 sm:space-y-6">
      <Link
        href="/s"
        className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink-muted transition hover:text-forest"
      >
        <Icon name="chevron-left" className="h-3.5 w-3.5" />
        Continue shopping
      </Link>
      <PageHeader
        eyebrow={<Badge tone="brand">Simulated payment</Badge>}
        title="Checkout"
        description="Prices, stock and totals are verified by the server before you pay. No real payment is charged."
        actions={
          <ol className="flex items-center gap-2 text-[12px] font-bold" aria-label="Checkout progress">
            <li
              aria-current={step === "address" ? "step" : undefined}
              className={`rounded-lg px-3 py-1.5 ${step === "address" ? "bg-forest text-white" : "bg-mint text-deep"}`}
            >
              1. Address
            </li>
            <li className="text-line-strong" aria-hidden>
              —
            </li>
            <li
              aria-current={step === "pay" ? "step" : undefined}
              className={`rounded-lg px-3 py-1.5 ${
                step === "pay" ? "bg-forest text-white" : "border border-line bg-white text-ink-muted"
              }`}
            >
              2. Payment
            </li>
          </ol>
        }
      />

      <div className="grid gap-5 md:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          {step === "address" ? (
            <SectionCard title="Select delivery address" subtitle="Stock and fees are checked for the nearest store.">
              <fieldset>
                <legend className="sr-only">Select delivery address</legend>
                {addresses === null ? (
                  <div className="space-y-2.5" role="status" aria-label="Loading addresses">
                    <Skeleton className="h-16 rounded-xl" />
                    <Skeleton className="h-16 rounded-xl" />
                  </div>
                ) : addresses.length === 0 ? (
                  <p className="mb-3 rounded-xl border border-dashed border-line-strong bg-canvas p-4 text-[13px] text-ink-muted">
                    No saved addresses yet. Add your first delivery address below.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {addresses.map((a) => (
                      <li key={a.id}>
                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition duration-[var(--duration-fast)] ${
                            addressId === a.id
                              ? "border-forest bg-mint/60 ring-1 ring-forest/20"
                              : "border-line hover:border-forest/35"
                          }`}
                        >
                          <input
                            type="radio"
                            name="addr"
                            className="mt-1 h-[18px] w-[18px] accent-forest"
                            checked={addressId === a.id}
                            onChange={() => setAddressId(a.id)}
                          />
                          <div className="min-w-0">
                            <p className="text-[14px] font-bold text-ink">{a.label}</p>
                            <p className="mt-0.5 text-[12px] text-ink-muted">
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
                  <p className="mt-1 text-[12px]">
                    {changed.bill.lines.length} item(s) are available there for {rupees(changed.bill.grandTotal)}. Confirm
                    to update your cart.
                  </p>
                  <Button variant="outline" size="sm" onClick={acceptChanges} className="mt-3">
                    Accept updated cart
                  </Button>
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
                {!busy && <Icon name="arrow-right" className="h-4 w-4" />}
              </Button>
            </SectionCard>
          ) : (
            <SectionCard title="Select payment method" subtitle="Choose how you would like to pay in this demo.">
              <Button variant="ghost" size="sm" onClick={() => setStep("address")} className="mb-3 px-2">
                <Icon name="chevron-left" className="h-3.5 w-3.5" />
                Change delivery address
              </Button>
              <fieldset>
                <legend className="sr-only">Select payment method</legend>
                <div className="space-y-2.5">
                  {METHODS.map((m) => (
                    <label
                      key={m.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition duration-[var(--duration-fast)] ${
                        method === m.id
                          ? "border-forest bg-mint/60 ring-1 ring-forest/20"
                          : "border-line hover:border-forest/35"
                      }`}
                    >
                      <input
                        type="radio"
                        name="pm"
                        className="h-[18px] w-[18px] accent-forest"
                        checked={method === m.id}
                        onChange={() => setMethod(m.id)}
                      />
                      <div>
                        <p className="text-[14px] font-bold text-ink">{m.label}</p>
                        <p className="text-[12px] text-ink-muted">{m.sub}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Notice tone="warning" className="mt-4 text-[13px]">
                <span className="inline-flex flex-wrap items-center gap-2">
                  <Badge tone="sun">Demo</Badge>
                  <span>Test payment environment — no real payment is charged and no order is fulfilled.</span>
                </span>
              </Notice>
              <Button type="button" disabled={!method} loading={busy} onClick={() => pay("success")} className="mt-4 w-full">
                {busy ? "Placing order…" : `Pay ${rupees(session?.amount ?? 0)}`}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!method || busy}
                onClick={() => pay("fail")}
                className="mt-2.5 w-full text-ink-muted"
              >
                Simulate a failed payment
              </Button>
            </SectionCard>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
        </div>

        <aside className="h-fit md:sticky md:top-24">
          <SectionCard title="Order summary">
            {bill ? (
              <>
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {bill.lines.map((l) => (
                    <div key={l.variantId} className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProductVisual name={l.name} emoji={l.emoji} size="sm" />
                        <span className="min-w-0 text-ink">
                          <span className="font-medium">
                            {l.qty} × {l.name}
                          </span>{" "}
                          <span className="text-[11px] text-ink-muted">{l.unit}</span>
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
                <div className="mt-3 flex justify-between border-t border-line pt-3 text-[15px] font-bold text-ink">
                  <span>To pay</span>
                  <span className="tabular-nums">{rupees(session!.amount)}</span>
                </div>
                {bill.savings > 0 && (
                  <p className="mt-2.5 rounded-xl bg-success-50 p-2 text-center text-[12px] font-bold text-deep">
                    Saving {rupees(bill.savings)} on this order
                  </p>
                )}
                <p className="mt-3 text-[12px] text-ink-muted">Estimated arrival: ~{session?.etaMinutes} minutes.</p>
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
                  <div className="mt-3 space-y-1 border-t border-line pt-2.5 text-[12px] text-ink-secondary">
                    {cart.tip > 0 && <Line k="Rider tip (selected)" v={cart.tip} />}
                    {cart.donate && <Line k="Charity donation" v={1} />}
                  </div>
                )}
                <p className="mt-3 rounded-xl border border-line bg-canvas p-2.5 text-[12px] text-ink-muted">
                  Exact stock, delivery fee, and final total are confirmed once you select an address.
                </p>
              </>
            )}
          </SectionCard>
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
      <Button variant="outline" size="sm" className="mt-4" onClick={() => setOpen(true)}>
        <Icon name="plus" className="h-3.5 w-3.5" />
        Add a new address
      </Button>
    );
  }
  return (
    <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl border border-line bg-canvas/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-bold text-ink">New delivery address</span>
        <Button variant="ghost" size="sm" className="h-8 px-2 text-[12px]" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {["Home", "Work", "Other"].map((l) => (
          <button
            type="button"
            key={l}
            onClick={() => setForm({ ...form, label: l })}
            aria-pressed={form.label === l}
            className={`min-h-10 rounded-xl border px-4 text-[12px] font-bold transition duration-[var(--duration-fast)] ${
              form.label === l ? "border-forest bg-mint text-deep" : "border-line bg-white text-ink hover:border-forest/35"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      <Field label="Street address" htmlFor="addr-line1">
        <Input
          id="addr-line1"
          required
          minLength={3}
          value={form.line1}
          onChange={(e) => setForm({ ...form, line1: e.target.value })}
          placeholder="Flat / house no., building, street"
        />
      </Field>
      <Field label="Delivery area" htmlFor="addr-area">
        <Select id="addr-area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })}>
          {PRESET_LOCATIONS.map((p) => (
            <option key={p.label}>{p.label}</option>
          ))}
        </Select>
      </Field>
      {error && <p role="alert" className="text-[12px] font-semibold text-danger">{error}</p>}
      <Button type="submit" loading={saving} className="w-full">
        {saving ? "Saving…" : "Save address"}
      </Button>
    </form>
  );
}

const Line = ({ k, v, freeLabel }: { k: string; v: number; freeLabel?: string }) => (
  <div className="flex justify-between">
    <span>{k}</span>
    <span className={`tabular-nums ${v === 0 && freeLabel ? "font-bold text-forest" : "font-medium text-ink"}`}>
      {v === 0 && freeLabel ? freeLabel : rupees(v)}
    </span>
  </div>
);
