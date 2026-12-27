"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { ProductVisual } from "@/components/product-visual";
import { useApp } from "@/components/providers";
import { Badge, Button, EmptyState, ErrorState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui-client";

interface HiddenItem {
  id: number;
  productId: number;
  variantId: number | null;
  feedbackType:
    | "not_interested"
    | "irrelevant"
    | "too_expensive"
    | "wrong_category"
    | "dietary_mismatch"
    | "already_purchased"
    | "prefer_alternative";
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  productName: string;
  brand: string;
  unit: string | null;
  emoji: string;
  effect: "excluded" | "deprioritized";
  productExists: boolean;
}

const FEEDBACK_REASON_LABELS: Record<HiddenItem["feedbackType"], string> = {
  not_interested: "Not interested",
  irrelevant: "Not relevant to me",
  too_expensive: "Too expensive",
  wrong_category: "Wrong category",
  dietary_mismatch: "Dietary mismatch",
  already_purchased: "Already purchased",
  prefer_alternative: "Prefer an alternative",
};

export default function HiddenProductsPage() {
  const { userEmail, notify } = useApp();
  const [items, setItems] = useState<HiddenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restoringIds, setRestoringIds] = useState<Set<number>>(new Set());
  const [restoreAllOpen, setRestoreAllOpen] = useState(false);
  const [restoringAll, setRestoringAll] = useState(false);

  const load = useCallback(async () => {
    if (!userEmail) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/recommendations/feedback");
      if (!res.ok) {
        setError("Could not load your hidden recommendations.");
        return;
      }
      const d = await res.json();
      setItems(Array.isArray(d.feedback) ? (d.feedback as HiddenItem[]) : []);
    } catch {
      setError("Network error while loading hidden recommendations.");
    } finally {
      setLoading(false);
    }
  }, [userEmail]);

  useEffect(() => {
    load();
  }, [load]);

  async function restoreOne(item: HiddenItem) {
    if (restoringIds.has(item.productId)) return;
    setRestoringIds((prev) => new Set(prev).add(item.productId));
    try {
      const res = await fetch(`/api/recommendations/feedback?productId=${encodeURIComponent(String(item.productId))}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        notify("Could not restore product. Please try again.", "error");
        return;
      }
      setItems((prev) => prev.filter((x) => x.productId !== item.productId));
      notify(`Restored ${item.productName}`, "success");
    } catch {
      notify("Network error while restoring product.", "error");
    } finally {
      setRestoringIds((prev) => {
        const next = new Set(prev);
        next.delete(item.productId);
        return next;
      });
    }
  }

  async function restoreAll() {
    setRestoringAll(true);
    try {
      const res = await fetch("/api/recommendations/feedback?all=1", { method: "DELETE" });
      if (!res.ok) {
        notify("Could not restore all products.", "error");
        return;
      }
      setItems([]);
      notify("All hidden products restored", "success");
    } catch {
      notify("Network error while restoring products.", "error");
    } finally {
      setRestoringAll(false);
      setRestoreAllOpen(false);
    }
  }

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="eye-off"
          title="Sign in to manage hidden products"
          description="View products you dismissed or deprioritized from personalized recommendations and restore them anytime."
          action={{ label: "Log in / Sign up", href: "/login?next=/account/hidden-products" }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 sm:space-y-6">
      <nav className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-ink-muted" aria-label="Breadcrumb">
        <Link href="/account" className="transition hover:text-forest">
          Profile &amp; Settings
        </Link>
        <Icon name="chevron-right" className="h-3 w-3" />
        <span className="text-ink">Hidden products</span>
      </nav>

      <PageHeader
        eyebrow={<Badge tone="brand">Recommendation feedback</Badge>}
        title="Hidden Recommendations"
        description="Products you dismissed or deprioritized. Restoring makes them eligible again — search always shows them."
        actions={
          items.length > 0 ? (
            <Button variant="outline" size="sm" onClick={() => setRestoreAllOpen(true)}>
              Restore all ({items.length})
            </Button>
          ) : undefined
        }
      />

      {error && (
        <ErrorState title="Hidden products unavailable" description={error}>
          <Button onClick={load}>Try again</Button>
        </ErrorState>
      )}

      {loading ? (
        <div className="space-y-3" role="status" aria-label="Loading hidden products">
          <Skeleton className="h-24 rounded-panel" />
          <Skeleton className="h-24 rounded-panel" />
        </div>
      ) : error ? null : items.length === 0 ? (
        <EmptyState
          icon="sparkles"
          title="No hidden recommendations"
          description="Products you dismiss or mark as irrelevant on the homepage will appear here so you can restore them anytime."
          action={{ label: "Back to recommendations", href: "/" }}
        />
      ) : (
        <>
          <Notice tone="info" className="text-[13px]">
            Feedback only changes personalized recommendations. Search results still show these products.
          </Notice>
          <ul className="space-y-3">
            {items.map((item) => {
              const busy = restoringIds.has(item.productId);
              const isExcluded = item.effect === "excluded";
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line bg-surface p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <ProductVisual name={item.productName} emoji={item.emoji} size="sm" dimmed={!item.productExists} />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.productExists ? (
                          <Link href={`/p/${item.productId}`} className="truncate text-[14px] font-bold text-deep hover:underline">
                            {item.productName}
                          </Link>
                        ) : (
                          <span className="truncate text-[14px] font-bold text-ink-muted">{item.productName}</span>
                        )}
                        <Badge tone={isExcluded ? "danger" : "warning"}>
                          {isExcluded ? "Excluded" : "Ranked lower"}
                        </Badge>
                      </div>
                      <p className="text-[12px] text-ink-muted">
                        {[item.brand, item.unit].filter(Boolean).join(" · ")}
                        {item.brand || item.unit ? " · " : ""}
                        Reason: <b className="text-ink-secondary">{FEEDBACK_REASON_LABELS[item.feedbackType] ?? item.feedbackType}</b>
                      </p>
                      {item.reason && <p className="text-[11px] text-ink-secondary">“{item.reason}”</p>}
                      <p className="text-[11px] text-ink-subtle">
                        Updated {new Date(item.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                      </p>
                    </div>
                  </div>

                  <Button variant="outline" size="sm" loading={busy} disabled={busy} onClick={() => restoreOne(item)}>
                    {busy ? "Restoring…" : "Restore"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={restoreAllOpen}
        onClose={() => setRestoreAllOpen(false)}
        onConfirm={restoreAll}
        title="Restore all hidden products?"
        description={`This restores all ${items.length} product${items.length === 1 ? "" : "s"} so they become eligible for personalized recommendations again.`}
        confirmLabel="Restore all"
        loading={restoringAll}
      />
    </div>
  );
}
