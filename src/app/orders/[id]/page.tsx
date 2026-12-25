"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ChatBox } from "@/components/chat";
import { Icon } from "@/components/icons";
import { ProductVisual } from "@/components/product-visual";
import { rupees, useApp, useCart } from "@/components/providers";
import { Button, EmptyState } from "@/components/ui";
import { APP_NAME } from "@/lib/config";
import type { OrderView } from "@/lib/orders";
import { STAGE_TEXT, STAGES } from "@/lib/orderSim";

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { aiEnabled, notify } = useApp();
  const cart = useCart();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Order not found");
        return undefined;
      }
      setOrder(data);
      return data as OrderView;
    } catch {
      setError("Network error while loading order.");
      return undefined;
    }
  }, [id]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      const o = await load();
      if (!stopped && o?.refreshAfterMs) timer = setTimeout(tick, o.refreshAfterMs);
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  async function cancel() {
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${id}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? "Could not cancel order.", "error");
        return;
      }
      notify("Order cancelled", "info");
      setConfirmCancel(false);
      await load();
    } catch {
      notify("Network error while cancelling order.", "error");
    } finally {
      setCancelling(false);
    }
  }

  function reorder() {
    if (!order) return;
    for (const l of order.lines) {
      cart.setQty(
        { variantId: l.variant_id, name: l.name, price: Number(l.unit_price), emoji: l.emoji, unit: l.unit_label },
        l.qty,
      );
    }
    notify(`Added ${order.lines.length} item(s) to your cart`, "success");
  }

  if (error) {
    return (
      <div className="py-10">
        <EmptyState
          icon="package"
          title={error === "needs_login" ? "Sign in required" : "Order unavailable"}
          description={error === "needs_login" ? "Please log in to view this order." : error}
          action={{
            label: error === "needs_login" ? "Log in" : "Back to orders",
            href: error === "needs_login" ? `/login?next=/orders/${id}` : "/orders",
          }}
        />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="skeleton h-36 rounded-3xl" />
        <div className="skeleton h-20 rounded-2xl" />
        <div className="skeleton h-48 rounded-2xl" />
      </div>
    );
  }

  const live = order.status !== "delivered" && order.status !== "cancelled";
  const stageIdx = STAGES.indexOf(order.status);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/orders" className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-ink-muted hover:text-brand-700">
        ← My orders
      </Link>

      <section
        className={`rounded-panel p-6 text-white shadow-[var(--shadow-card)] ${
          order.status === "cancelled" ? "bg-deep" : "bg-forest"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-90">Order #{order.id}</p>
          {live && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> Live tracking
            </span>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
          {live ? `Arriving in ~${order.minutesLeft} min` : order.status === "delivered" ? "Order delivered" : "Order cancelled"}
        </h1>
        <p className="mt-1 text-sm opacity-90">{order.statusText}</p>
        {order.status !== "cancelled" && (
          <div
            className="mt-5 flex gap-1.5"
            role="progressbar"
            aria-label="Order progress"
            aria-valuemin={1}
            aria-valuemax={STAGES.length - 1}
            aria-valuenow={Math.max(1, stageIdx)}
          >
            {STAGES.slice(1).map((s, i) => (
              <div key={s} className="flex-1 space-y-1.5">
                <div className={`h-1.5 rounded-full transition-colors ${i + 1 <= stageIdx ? "bg-white" : "bg-white/30"}`} />
                <span className="hidden truncate text-[10px] font-medium opacity-85 sm:block">{STAGE_TEXT[s]}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {order.rider && order.status !== "cancelled" && (
        <section className="flex items-center gap-3.5 rounded-2xl border border-line bg-white p-4 shadow-[var(--shadow-card)]">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-mint text-forest" aria-hidden>
            <Icon name="bike" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-ink">{order.rider.name} is your delivery partner</p>
            <p className="text-xs text-ink-muted">
              Rider rating {order.rider.rating} · Dispatched from {order.storeName}
            </p>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-white p-5 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 text-sm font-bold text-ink">Order timeline</h2>
        <ol className="space-y-2.5 text-sm">
          {order.events.map((e, i) => (
            <li key={`${e.status}-${i}`} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5 text-ink">
                <span className={`h-2 w-2 rounded-full ${i === order.events.length - 1 ? "bg-brand" : "bg-line-strong"}`} aria-hidden />
                <span className={i === order.events.length - 1 ? "font-semibold" : "text-ink-muted"}>
                  {STAGE_TEXT[e.status] ?? e.status}
                </span>
              </span>
              <span className="text-xs tabular-nums text-ink-muted">
                {new Date(e.at).toLocaleTimeString("en-IN", { timeStyle: "short" })}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 text-sm shadow-[var(--shadow-card)]">
        <h2 className="mb-3 font-bold text-ink">{order.lines.length} item(s)</h2>
        <div className="space-y-2">
          {order.lines.map((l) => (
            <div key={l.variant_id} className="flex items-center justify-between gap-2 text-[13px]">
              <div className="flex min-w-0 items-center gap-2.5">
                <ProductVisual name={l.name} emoji={l.emoji} size="sm" />
                <span className="min-w-0 text-ink">
                  {l.qty} × {l.name} <span className="text-xs text-ink-muted">{l.unit_label}</span>
                </span>
              </div>
              <span className="shrink-0 font-semibold tabular-nums">{rupees(Number(l.unit_price) * l.qty)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px] text-ink-secondary">
          <div className="flex justify-between">
            <span>Items</span>
            <span className="tabular-nums">{rupees(order.bill.itemsTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Fees</span>
            <span className="tabular-nums">
              {rupees(order.bill.deliveryFee + order.bill.handlingFee + order.bill.smallCartFee + order.bill.surgeFee)}
            </span>
          </div>
          {order.bill.tip > 0 && (
            <div className="flex justify-between">
              <span>Tip</span>
              <span className="tabular-nums">{rupees(order.bill.tip)}</span>
            </div>
          )}
          {order.bill.donation > 0 && (
            <div className="flex justify-between">
              <span>Donation</span>
              <span className="tabular-nums">{rupees(order.bill.donation)}</span>
            </div>
          )}
        </div>
        <div className="mt-3 flex justify-between border-t border-line pt-3 text-base font-bold text-ink">
          <span>Paid via {order.paymentMode}</span>
          <span className="tabular-nums">{rupees(order.bill.grandTotal)}</span>
        </div>
        <p className="mt-3 rounded-xl border border-line bg-canvas p-3 text-xs text-ink-muted">
          Delivering to <b className="text-ink">{order.address.label}</b>: {order.address.line1}
          {order.address.area ? `, ${order.address.area}` : ""}
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="button" onClick={reorder}>
          Reorder items
        </Button>
        {(order.status === "placed" || order.status === "confirmed") && !confirmCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmCancel(true)}
            className="border-danger-200 text-danger hover:bg-danger-50"
          >
            Cancel order
          </Button>
        )}
        {confirmCancel && (
          <div className="flex items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-xs">
            <span className="font-semibold text-danger">Cancel this order?</span>
            <button
              type="button"
              disabled={cancelling}
              aria-busy={cancelling}
              onClick={cancel}
              className="h-8 rounded-lg bg-danger px-3 font-bold text-white hover:bg-danger-hover disabled:opacity-50"
            >
              {cancelling ? "Cancelling…" : "Yes, cancel"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              className="font-semibold text-danger underline"
            >
              Keep
            </button>
          </div>
        )}
        <Button type="button" variant="ai" onClick={() => setSupportOpen((v) => !v)}>
          <Icon name="sparkles" className="h-4 w-4" />
          {supportOpen ? "Close support chat" : "Need help with this order?"}
        </Button>
      </div>

      {supportOpen && (
        <section className="h-[28rem] overflow-hidden rounded-3xl border border-lavender-200 bg-white shadow-[var(--shadow-card)]">
          <ChatBox
            intro={
              aiEnabled
                ? `Hi! I'm ${APP_NAME} Support for Order #${order.id}. I can check your delivery status, report missing or damaged items, check refund eligibility, or cancel before packing.`
                : `Hi! I'm ${APP_NAME} Order Support (status lookup mode) for Order #${order.id}. Live AI chat is currently off, so responses are generated directly from your order status and policy.`
            }
            suggestions={["Where is my order?", "An item was missing", "One item was damaged", "How can I cancel my order?"]}
            send={async (history) => {
              const res = await fetch("/api/ai/support", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ orderId: order.id, messages: history }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error ?? "Support assistant unavailable");
              load();
              return { reply: data.reply, toolsUsed: data.toolsUsed };
            }}
          />
        </section>
      )}
    </div>
  );
}
