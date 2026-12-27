"use client";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { ProductVisual } from "@/components/product-visual";
import { rupees, useApp, useCart } from "@/components/providers";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Notice,
  PageHeader,
  Select,
  Skeleton,
} from "@/components/ui";
import { Tabs } from "@/components/ui-client";
import type { RestockView } from "@/lib/replenishment";
import type { RestockConfidence, RestockPrediction, RestockStatus } from "@/lib/restock/predictor";

function statusMeta(status: RestockStatus, daysUntil: number | null): { label: string; tone: "lime" | "danger" | "warning" | "neutral" | "sun" | "brand" } {
  switch (status) {
    case "overdue":
      return {
        label: daysUntil != null ? `Overdue ${Math.abs(daysUntil)}d` : "Overdue",
        tone: "danger",
      };
    case "due_soon":
      return {
        label: daysUntil != null ? `Due in ~${Math.max(0, daysUntil)}d` : "Due soon",
        tone: "brand",
      };
    case "upcoming":
      return {
        label: daysUntil != null ? `In ~${daysUntil}d` : "Upcoming",
        tone: "neutral",
      };
    case "unavailable":
      return { label: "Unavailable", tone: "neutral" };
    case "learning":
    default:
      return { label: "Learning", tone: "sun" };
  }
}

function confidenceMeta(c: RestockConfidence): { label: string; tone: "success" | "brand" | "sun" | "neutral" } {
  switch (c) {
    case "high":
      return { label: "High confidence", tone: "success" };
    case "medium":
      return { label: "Medium confidence", tone: "brand" };
    case "manual":
      return { label: "Your schedule", tone: "brand" };
    case "low":
    default:
      return { label: "Low confidence", tone: "sun" };
  }
}

type RestockFilter = "all" | "due" | "upcoming" | "learning";

export default function RestockPage() {
  const { userEmail, notify, location, openPanel } = useApp();
  const cart = useCart();
  const [predictions, setPredictions] = useState<RestockPrediction[]>([]);
  const [reminders, setReminders] = useState<RestockView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<RestockFilter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/replenishment${showAll ? "?all=1" : ""}`);
      if (!res.ok) {
        setError("Could not load your restock intelligence right now.");
        return;
      }
      const d = await res.json();
      setPredictions(Array.isArray(d.predictions) ? d.predictions : []);
      setReminders(Array.isArray(d.reminders) ? d.reminders : []);
    } catch {
      setError("Network error while loading restock predictions.");
    } finally {
      setLoading(false);
    }
  }, [showAll]);

  useEffect(() => {
    if (userEmail) load();
    else setLoading(false);
  }, [userEmail, load]);

  async function patchReminder(id: number, body: Record<string, unknown>, msg: string) {
    const res = await fetch(`/api/replenishment/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      notify(msg, "success");
      load();
    } else {
      notify("Could not update reminder", "error");
    }
  }

  async function addItem(variantId: number, name: string, emoji: string, unitLabel: string, key: string) {
    if (!location?.storeId) {
      notify("Choose a delivery location first to check live price.", "info");
      openPanel("location");
      return;
    }

    setAddingKey(key);
    try {
      const nextQty = cart.qtyOf(variantId) + 1;
      const res = await fetch("/api/cart/price", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lines: [{ variantId, qty: nextQty }] }),
      });
      const data = await res.json();
      if (res.status === 409 && data.error === "needs_location") {
        notify("Choose a delivery location first to check live price.", "info");
        openPanel("location");
        return;
      }
      if (!res.ok) {
        notify(data.error ?? `Could not fetch live price for ${name}.`, "error");
        return;
      }

      const pricedLine = Array.isArray(data?.bill?.lines)
        ? data.bill.lines.find((l: { variantId: number }) => l.variantId === variantId)
        : undefined;

      if (!pricedLine || typeof pricedLine.unitPrice !== "number" || pricedLine.unitPrice <= 0) {
        notify(`${name} is currently unavailable at your selected store.`, "error");
        return;
      }

      cart.setQty(
        {
          variantId,
          name: pricedLine.name ?? name,
          price: pricedLine.unitPrice,
          emoji: pricedLine.emoji ?? emoji,
          unit: pricedLine.unit ?? unitLabel,
        },
        pricedLine.qty ?? nextQty,
      );
      notify(`Added ${name} (₹${pricedLine.unitPrice}) to basket`, "success");
    } catch {
      notify(`Network error while checking price for ${name}. Please retry.`, "error");
    } finally {
      setAddingKey(null);
    }
  }

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="refresh"
          title="Smart restock intelligence"
          description="Sign in to track completed purchases, see median reorder cycles with honest confidence levels, and manage reminders."
          action={{ label: "Log in / Sign up", href: "/login?next=/restock" }}
        />
      </div>
    );
  }

  const hasLearning = predictions.some((p) => p.status === "learning");
  const showPredictions = predictions.length > 0;
  const dueCount = predictions.filter((p) => p.status === "overdue" || p.status === "due_soon").length;
  const upcomingCount = predictions.filter((p) => p.status === "upcoming" || p.status === "unavailable").length;

  const filteredPredictions = predictions.filter((p) => {
    if (filter === "all") return true;
    if (filter === "due") return p.status === "overdue" || p.status === "due_soon";
    if (filter === "upcoming") return p.status === "upcoming" || p.status === "unavailable";
    return p.status === "learning";
  });

  const filterTabs: { id: RestockFilter; label: string }[] = [
    { id: "all", label: `All (${predictions.length})` },
    { id: "due", label: `Due (${dueCount})` },
    { id: "upcoming", label: `Upcoming (${upcomingCount})` },
    { id: "learning", label: `Learning (${predictions.length - dueCount - upcomingCount})` },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow={<Badge tone="brand">Purchase-interval intelligence</Badge>}
        title="Stay stocked. Stay ready."
        description="Estimated from your completed orders only — grouped by exact pack size using median intervals."
        actions={
          <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Hide snoozed / disabled" : "Show all items"}
          </Button>
        }
      />

      {hasLearning && (
        <Notice tone="info" className="text-[13px]">
          Items marked <b>Learning</b> don&apos;t have enough completed repeat purchases yet to estimate a reliable date.
          You can still set a manual cycle anytime.
        </Notice>
      )}

      {!location?.storeId && (showPredictions || reminders.length > 0) && (
        <Notice tone="info" className="text-[13px]">
          Select a delivery location to revalidate live stock and current prices.
        </Notice>
      )}

      {error && (
        <ErrorState title="Restock unavailable" description={error}>
          <Button onClick={load}>Try again</Button>
        </ErrorState>
      )}

      {loading ? (
        <div className="space-y-3" role="status" aria-label="Loading restock predictions">
          <Skeleton className="h-36 rounded-panel" />
          <Skeleton className="h-36 rounded-panel" />
        </div>
      ) : error ? null : !showPredictions && reminders.length === 0 ? (
        <EmptyState
          icon="shopping-bag"
          title="No restock predictions yet"
          description="Complete an order and Zuno will start learning your purchasing intervals right here."
          action={{ label: "Browse groceries", href: "/" }}
        />
      ) : showPredictions ? (
        <>
          <Tabs tabs={filterTabs} value={filter} onChange={setFilter} label="Filter restock predictions" />
          {filteredPredictions.length === 0 ? (
            <EmptyState
              icon="refresh"
              title="Nothing in this group"
              description="Try another filter to see your restock predictions."
              action={{ label: "Show all items", onClick: () => setFilter("all") }}
            />
          ) : (
            <ul className="space-y-3.5">
              {filteredPredictions.map((p) => {
                const st = statusMeta(p.status, p.daysUntilRestock);
                const conf = confidenceMeta(p.confidence);
                const key = `p-${p.productId}-${p.variantId}`;
                const isUrgent = p.status === "overdue" || p.status === "due_soon";
                const outOfStock = Boolean(location?.storeId && !p.available);

                return (
                  <li
                    key={key}
                    className={`rounded-panel border p-4 shadow-[var(--shadow-card)] sm:p-5 ${
                      isUrgent ? "border-forest/35 bg-mint/50" : "border-line bg-surface"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <ProductVisual name={p.name} emoji={p.emoji} size="sm" />
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-card-title text-ink">{p.name}</h2>
                            <span className="text-[12px] font-medium text-ink-muted">{p.unitLabel}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={st.tone}>{st.label}</Badge>
                            <Badge tone={conf.tone}>{conf.label}</Badge>
                          </div>
                          <p className="text-[13px] leading-5 text-ink-secondary">{p.explanation}</p>
                          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
                            <div className="inline-flex gap-1">
                              <dt>Last purchased:</dt>
                              <dd className="font-bold text-ink">
                                {new Date(p.lastPurchasedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                              </dd>
                            </div>
                            {p.typicalIntervalDays != null && (
                              <div className="inline-flex gap-1">
                                <dt>Typical interval:</dt>
                                <dd className="font-bold text-ink">{p.typicalIntervalDays}d</dd>
                              </div>
                            )}
                            {p.estimatedNextRestockAt && (
                              <div className="inline-flex gap-1">
                                <dt>Est. restock:</dt>
                                <dd className="font-bold text-ink">
                                  {new Date(p.estimatedNextRestockAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                                </dd>
                              </div>
                            )}
                            {p.currentPrice != null && (
                              <div className="inline-flex gap-1">
                                <dt>Live price:</dt>
                                <dd className="font-bold tabular-nums text-deep">{rupees(p.currentPrice)}</dd>
                              </div>
                            )}
                          </dl>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        disabled={outOfStock}
                        loading={addingKey === key}
                        onClick={() => addItem(p.variantId, p.name, p.emoji, p.unitLabel, key)}
                      >
                        {outOfStock ? "Out of stock" : addingKey === key ? "Checking…" : "Add to basket"}
                      </Button>
                    </div>

                    {p.reminderId != null && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 px-3 text-[12px]"
                          onClick={() => patchReminder(p.reminderId!, { snoozeDays: 3 }, `Snoozed ${p.name} for 3 days`)}
                        >
                          <Icon name="clock" className="h-3.5 w-3.5" />
                          Snooze 3d
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 px-3 text-[12px]"
                          onClick={() => patchReminder(p.reminderId!, { dismiss: true }, `Dismissed ${p.name}`)}
                        >
                          Dismiss
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 px-3 text-[12px] text-ink-secondary hover:border-danger-200 hover:text-danger"
                          onClick={() =>
                            patchReminder(p.reminderId!, { disabled: !p.disabled }, p.disabled ? "Reminder re-enabled" : "Reminder disabled")
                          }
                        >
                          {p.disabled ? "Enable" : "Disable"}
                        </Button>
                        <label className="ml-auto flex items-center gap-2 text-[12px] font-semibold text-ink-muted">
                          <span>Manual cycle</span>
                          <Select
                            value={p.userOverrideDays ?? p.typicalIntervalDays ?? 14}
                            onChange={(e) =>
                              patchReminder(p.reminderId!, { overrideDays: Number(e.target.value) }, `Updated ${p.name} manual cycle`)
                            }
                            className="w-auto min-w-28 text-[12px] font-bold"
                            aria-label={`Manual restock cycle in days for ${p.name}`}
                          >
                            {[2, 3, 5, 7, 10, 14, 21, 30, 45, 60].map((d) => (
                              <option key={d} value={d}>
                                {d} days
                              </option>
                            ))}
                          </Select>
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <Notice tone="info" className="text-[13px]">
            Your recent orders are still in progress. Once delivered, Zuno will build purchase-interval predictions here.
          </Notice>
          <ul className="space-y-3">
            {reminders.map((r) => (
              <li key={r.id} className="rounded-panel border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ProductVisual name={r.name} emoji={r.emoji} size="sm" />
                    <div>
                      <p className="text-card-title text-ink">{r.name}</p>
                      <p className="text-[12px] text-ink-muted">{r.unitLabel} · Awaiting order completion</p>
                    </div>
                  </div>
                  <Badge tone="sun">Learning</Badge>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
