"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { ChatBox } from "@/components/chat";
import { Icon } from "@/components/icons";
import { ProductVisual } from "@/components/product-visual";
import { rupees, useApp, useCart } from "@/components/providers";
import { Button, EmptyState, Notice, OrderStatusPill, SectionCard, Skeleton } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui-client";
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
        setConfirmCancel(false);
        return;
      }
      notify("Order cancelled", "info");
      setConfirmCancel(false);
      await load();
    } catch {
      notify("Network error while cancelling order.", "error");
      setConfirmCancel(false);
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
      <div className="mx-auto max-w-2xl space-y-4" role="status" aria-label="Loading order">
        <Skeleton className="h-36 rounded-panel" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    );
  }

  const live = order.status !== "delivered" && order.status !== "cancelled";
  const stageIdx = STAGES.indexOf(order.status);
  const cancellable = order.status === "placed" || order.status === "confirmed";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/orders"
        className="inline-flex min-h-8 items-center gap-1 text-[12px] font-semibold text-ink-muted transition hover:text-forest"
      >
        <Icon name="chevron-left" className="h-3.5 w-3.5" />
        My orders
      </Link>

      <section
        className={`rounded-panel p-5 text-white shadow-[var(--shadow-card)] sm:p-6 ${
          order.status === "cancelled" ? "bg-deep" : "bg-forest"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-eyebrow text-white/80">Order #{order.id}</p>
          {live && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />
              Live tracking
            </span>
          )}
        </div>
        <h1 className="mt-2 text-[1.65rem] font-extrabold leading-tight tracking-tight sm:text-page-title">
          {live ? `Arriving in ~${order.minutesLeft} min` : order.status === "delivered" ? "Order delivered" : "Order cancelled"}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-white/85">{order.statusText}</p>
        {order.status !== "cancelled" && (
          <div
            className="mt-5 flex gap-1.5"
            role="progressbar"
            aria-label="Order progress"
            aria-valuemin={1}
            aria-valuemax={STAGES.length - 1}
            aria-valuenow={Math.max(1, stageIdx)}
            aria-valuetext={STAGE_TEXT[order.status]}
          >
            {STAGES.slice(1).map((s, i) => (
              <div key={s} className="flex flex-1 flex-col gap-1.5">
                <div className={`h-1.5 rounded-full transition-colors ${i + 1 <= stageIdx ? "bg-lime" : "bg-white/25"}`} />
                <span className="hidden truncate text-[10px] font-medium text-white/80 sm:block">{STAGE_TEXT[s]}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4">
          <OrderStatusPill status={order.status} />
        </div>
      </section>

      {order.rider && order.status !== "cancelled" && (
        <section className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-mint text-forest" aria-hidden>
            <Icon name="bike" className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[14px] font-bold text-ink">{order.rider.name} is your delivery partner</p>
            <p className="text-[12px] text-ink-muted">
              Rider rating {order.rider.rating} · Dispatched from {order.storeName}
            </p>
          </div>
        </section>
      )}

      <SectionCard title="Order timeline" subtitle="Simulated delivery stages for this demo order.">
        <ol className="space-y-2.5 text-[14px]">
          {order.events.map((e, i) => (
            <li key={`${e.status}-${i}`} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5 text-ink">
                <span
                  className={`h-2 w-2 rounded-full ${i === order.events.length - 1 ? "bg-forest" : "bg-line-strong"}`}
                  aria-hidden
                />
                <span className={i === order.events.length - 1 ? "font-semibold" : "text-ink-muted"}>
                  {STAGE_TEXT[e.status] ?? e.status}
                </span>
              </span>
              <span className="text-[12px] tabular-nums text-ink-muted">
                {new Date(e.at).toLocaleTimeString("en-IN", { timeStyle: "short" })}
              </span>
            </li>
          ))}
        </ol>
      </SectionCard>

      <SectionCard title={`${order.lines.length} item(s)`}>
        <div className="space-y-2">
          {order.lines.map((l) => (
            <div key={l.variant_id} className="flex items-center justify-between gap-2 text-[13px]">
              <div className="flex min-w-0 items-center gap-2.5">
                <ProductVisual name={l.name} emoji={l.emoji} size="sm" />
                <span className="min-w-0 text-ink">
                  {l.qty} × {l.name} <span className="text-[11px] text-ink-muted">{l.unit_label}</span>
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
        <div className="mt-3 flex justify-between border-t border-line pt-3 text-[15px] font-bold text-ink">
          <span>Paid via {order.paymentMode}</span>
          <span className="tabular-nums">{rupees(order.bill.grandTotal)}</span>
        </div>
        <p className="mt-3 rounded-xl border border-line bg-canvas p-3 text-[12px] text-ink-muted">
          Delivering to <b className="text-ink">{order.address.label}</b>: {order.address.line1}
          {order.address.area ? `, ${order.address.area}` : ""}
        </p>
      </SectionCard>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="button" onClick={reorder}>
          <Icon name="refresh" className="h-4 w-4" />
          Reorder items
        </Button>
        {cancellable && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmCancel(true)}
            className="border-danger-200 text-danger hover:bg-danger-50"
          >
            Cancel order
          </Button>
        )}
        <Button type="button" variant="ai" onClick={() => setSupportOpen((v) => !v)}>
          <Icon name="sparkles" className="h-4 w-4" />
          {supportOpen ? "Close support chat" : "Need help with this order?"}
        </Button>
      </div>

      {!cancellable && order.status !== "cancelled" && order.status !== "delivered" && (
        <Notice tone="info" className="text-[13px]">
          This order can no longer be cancelled because packing has started.
        </Notice>
      )}

      {supportOpen && (
        <section className="h-[28rem] overflow-hidden rounded-panel border border-lavender-200 bg-white shadow-[var(--shadow-card)]">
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

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => !cancelling && setConfirmCancel(false)}
        onConfirm={cancel}
        title={`Cancel Order #${order.id}?`}
        description="The order will be cancelled before packing. Any reserved stock is restored and the amount is excluded from your budget."
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        loading={cancelling}
      />
    </div>
  );
}
