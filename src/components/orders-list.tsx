"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "./icons";
import { ProductVisual } from "./product-visual";
import { EmptyState, OrderStatusPill } from "./ui";
import { Tabs } from "./ui-client";
import type { OrderStatus } from "@/lib/types";

interface OrderSummary {
  id: number;
  status: OrderStatus;
  placedAt: string;
  total: number;
  items: { name: string; emoji: string; qty: number }[];
}

type FilterKey = "all" | "active" | "delivered" | "cancelled";

export function OrdersList({ orders }: { orders: OrderSummary[] }) {
  const [filter, setFilter] = useState<FilterKey>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return orders;
    if (filter === "active") return orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled");
    return orders.filter((o) => o.status === filter);
  }, [orders, filter]);

  if (orders.length === 0) {
    return (
      <EmptyState
        icon="package"
        title="No orders yet"
        description="Your past and active orders will appear here after you place your first order."
        action={{ label: "Start shopping", href: "/" }}
      />
    );
  }

  const tabs: { id: FilterKey; label: string }[] = [
    { id: "all", label: `All (${orders.length})` },
    { id: "active", label: "Active" },
    { id: "delivered", label: "Delivered" },
    { id: "cancelled", label: "Cancelled" },
  ];

  return (
    <div className="space-y-4">
      <Tabs tabs={tabs} value={filter} onChange={setFilter} label="Filter orders by status" />

      {filtered.length === 0 ? (
        <EmptyState
          icon="search"
          title={`No ${filter} orders`}
          description="Try switching to another status filter to see your orders."
          action={{ label: "Show all orders", onClick: () => setFilter("all") }}
        />
      ) : (
        <ul className="space-y-3">
          {filtered.map((o) => (
            <li key={o.id}>
              <Link
                href={`/orders/${o.id}`}
                className="block rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-[var(--shadow-card-hover)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-extrabold text-deep">Order #{o.id}</span>
                  <OrderStatusPill status={o.status} />
                </div>
                <p className="mt-1 text-[12px] text-ink-muted">
                  {new Date(o.placedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                  <b className="tabular-nums text-ink">₹{o.total}</b> · {o.items.reduce((s, i) => s + i.qty, 0)} item(s)
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {o.items.slice(0, 8).map((i, idx) => (
                    <span key={idx} title={`${i.qty} × ${i.name}`} className="inline-flex">
                      <ProductVisual name={i.name} emoji={i.emoji} size="sm" />
                    </span>
                  ))}
                  {o.items.length > 8 && (
                    <span className="flex h-10 items-center justify-center rounded-lg bg-surface-sunk px-2.5 text-[12px] font-bold text-ink-muted">
                      +{o.items.length - 8}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                  <p className="truncate text-[12px] text-ink-muted">
                    {o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
                  </p>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-bold text-forest">
                    View details <Icon name="chevron-right" className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
