"use client";
import Link from "next/link";
import { useState } from "react";
import type { ProductCard as Card } from "@/lib/types";
import { Icon } from "./icons";
import { ProductVisual } from "./product-visual";
import { rupees, useApp, useCart } from "./providers";

const FEEDBACK_QUICK_OPTIONS = [
  { type: "not_interested", label: "Not interested" },
  { type: "too_expensive", label: "Too expensive" },
  { type: "irrelevant", label: "Not relevant" },
  { type: "already_purchased", label: "Already have" },
  { type: "dietary_mismatch", label: "Diet mismatch" },
] as const;

interface AltItem {
  card: Card;
  reason: string;
}

export function AddButton({ card, size = "md" }: { card: Card; size?: "md" | "lg" }) {
  const { qtyOf, setQty } = useCart();
  const qty = qtyOf(card.variantId);
  const limit = Math.min(card.stock, card.maxPerOrder);
  const base = size === "lg" ? "h-11 min-w-28 text-[14px]" : "h-9 min-w-[76px] text-[12px]";

  if (card.stock <= 0) {
    return (
      <span className={`${base} inline-flex items-center justify-center rounded-xl border border-line bg-surface-sunk px-2 text-[11px] font-semibold text-ink-muted`}>
        Out of stock
      </span>
    );
  }
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setQty(card, 1);
        }}
        className={`${base} rounded-xl border border-forest bg-mint px-3 font-extrabold text-deep transition duration-150 hover:bg-forest hover:text-white active:scale-95`}
      >
        Add
      </button>
    );
  }
  return (
    <div
      className={`${base} inline-flex items-center justify-between rounded-xl bg-forest px-1 font-extrabold text-white shadow-xs`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button
        type="button"
        aria-label={`Remove one ${card.name}`}
        className="flex h-full items-center justify-center px-2 text-base leading-none transition hover:opacity-80 active:scale-90"
        onClick={() => setQty(card, qty - 1)}
      >
        −
      </button>
      <span aria-live="polite" className="min-w-4 text-center tabular-nums">
        {qty}
      </span>
      <button
        type="button"
        aria-label={`Add one ${card.name}`}
        className="flex h-full items-center justify-center px-2 text-base leading-none transition hover:opacity-80 active:scale-90 disabled:opacity-40"
        disabled={qty >= limit}
        onClick={() => setQty(card, qty + 1)}
      >
        +
      </button>
    </div>
  );
}

export function ProductTile({
  card,
  goalLabel,
  reason,
  enableFeedback = false,
}: {
  card: Card;
  goalLabel?: string;
  reason?: string;
  enableFeedback?: boolean;
}) {
  const { notify } = useApp();
  const off = card.mrp > card.price ? Math.round(((card.mrp - card.price) / card.mrp) * 100) : 0;
  const lowStock = card.stock > 0 && card.stock <= 3;

  const [fbOpen, setFbOpen] = useState(false);
  const [fbBusy, setFbBusy] = useState(false);
  const [dismissedLabel, setDismissedLabel] = useState<string | null>(null);
  const [alts, setAlts] = useState<AltItem[] | null>(null);

  async function sendFeedback(feedbackType: (typeof FEEDBACK_QUICK_OPTIONS)[number]["type"], label: string) {
    setFbBusy(true);
    try {
      const res = await fetch("/api/recommendations/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: card.productId, variantId: card.variantId, feedbackType }),
      });
      if (!res.ok) {
        notify("Could not save feedback", "error");
        return;
      }
      setDismissedLabel(label);
      setFbOpen(false);
      notify("Feedback saved — future picks will adapt", "success");
    } catch {
      notify("Network error saving feedback", "error");
    } finally {
      setFbBusy(false);
    }
  }

  async function undo() {
    setFbBusy(true);
    try {
      const res = await fetch(`/api/recommendations/feedback?productId=${card.productId}`, { method: "DELETE" });
      if (res.ok) {
        setDismissedLabel(null);
        setAlts(null);
        notify("Feedback undone", "info");
      } else {
        notify("Could not undo feedback", "error");
      }
    } finally {
      setFbBusy(false);
    }
  }

  async function loadAlternatives() {
    setFbBusy(true);
    try {
      const res = await fetch(`/api/recommendations/alternatives?productId=${card.productId}&limit=2&preferCheaper=1`);
      if (!res.ok) {
        notify("Could not load alternatives", "error");
        return;
      }
      const d = await res.json();
      setAlts(Array.isArray(d.alternatives) ? d.alternatives : []);
    } finally {
      setFbBusy(false);
    }
  }

  if (dismissedLabel) {
    return (
      <div className="flex h-full flex-col justify-between gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-sunk p-3 text-[12px]">
        <div className="space-y-1">
          <p className="font-bold text-ink">Hidden: {dismissedLabel}</p>
          <p className="truncate text-[11px] text-ink-muted">{card.name}</p>
          {alts && alts.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-line pt-2">
              {alts.map((a) => (
                <Link key={a.card.variantId} href={`/p/${a.card.productId}`} className="block rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-deep hover:bg-mint">
                  {a.card.name} · {rupees(a.card.price)}
                </Link>
              ))}
            </div>
          )}
          {alts && alts.length === 0 && (
            <p className="text-[11px] text-ink-muted">No in-stock alternatives found.</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          {!alts && (
            <button
              type="button"
              disabled={fbBusy}
              onClick={loadAlternatives}
              className="rounded-lg border border-line bg-white px-2 py-1.5 text-[11px] font-bold text-forest hover:border-forest/40 disabled:opacity-50"
            >
              Find alternative
            </button>
          )}
          <button
            type="button"
            disabled={fbBusy}
            onClick={undo}
            className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-ink-secondary hover:text-deep disabled:opacity-50"
          >
            Undo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group relative flex h-full flex-col rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-[var(--shadow-card-hover)]">
      {enableFeedback && (
        <div className="absolute right-2 top-2 z-20">
          <button
            type="button"
            aria-label={`Feedback for ${card.name}`}
            aria-expanded={fbOpen}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setFbOpen((v) => !v);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white/95 text-ink-muted shadow-xs transition hover:border-forest/40 hover:text-deep"
            title="Not interested / feedback"
          >
            <Icon name="x" className="h-3.5 w-3.5" />
          </button>
          {fbOpen && (
            <div className="absolute right-0 top-8 z-30 w-40 rounded-xl border border-line bg-white p-1.5 shadow-[var(--shadow-floating)]">
              <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">Tell Zuno why</p>
              {FEEDBACK_QUICK_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  disabled={fbBusy}
                  onClick={() => sendFeedback(opt.type, opt.label)}
                  className="block w-full rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-ink hover:bg-mint hover:text-deep disabled:opacity-50"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {off > 0 && (
        <span className="absolute left-2.5 top-2.5 z-10 rounded-md border border-coral-200 bg-coral-50 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-coral-700">
          {off}% OFF
        </span>
      )}

      <Link href={`/p/${card.productId}`} className="flex flex-1 flex-col focus-visible:outline-none">
        <ProductVisual
          name={card.name}
          emoji={card.emoji}
          size="card"
          dimmed={card.stock <= 0}
          className="mb-3"
        />

        <div className="flex flex-1 flex-col">
          {goalLabel && (
            <span className="mb-1 inline-flex w-fit max-w-full items-center gap-1 truncate rounded-md border border-brand-200 bg-mint px-1.5 py-0.5 text-[10px] font-bold text-deep">
              <Icon name="target" className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{goalLabel}</span>
            </span>
          )}
          <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{card.brand}</p>
          <p className="mt-0.5 line-clamp-2 min-h-[2.5rem] text-[14px] font-bold leading-5 text-ink">
            {card.name}
          </p>
          <div className="mb-2 mt-1 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] text-ink-muted">{card.unit}</span>
            {lowStock && (
              <span className="rounded-md border border-sun-200 bg-sun-50 px-1.5 py-0.5 text-[10px] font-bold text-sun-700">
                Only {card.stock} left
              </span>
            )}
          </div>
          {reason && (
            <p className="mb-2 line-clamp-2 text-[11px] leading-4 text-ink-secondary" title={reason}>
              {reason}
            </p>
          )}
          <div className="mt-auto flex flex-col leading-tight">
            <span className="text-[15px] font-extrabold tabular-nums text-deep">{rupees(card.price)}</span>
            {off > 0 ? (
              <span className="text-[11px] tabular-nums text-ink-subtle line-through">{rupees(card.mrp)}</span>
            ) : null}
          </div>
        </div>
      </Link>

      <div className="mt-2.5 flex items-center justify-end">
        <AddButton card={card} />
      </div>
    </div>
  );
}

export function ProductGrid({ products }: { products: Card[] }) {
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
        <span className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface-sunk text-forest" aria-hidden>
          <Icon name="search" className="h-5 w-5" />
        </span>
        <p className="text-card-title text-ink">No matching products found</p>
        <p className="text-supporting mt-1">Try adjusting your filters or searching another term.</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {products.map((p) => (
        <ProductTile key={p.variantId} card={p} />
      ))}
    </div>
  );
}

export function ProductRail({
  products,
  labels,
  reasons,
  enableFeedback = false,
}: {
  products: Card[];
  labels?: Record<number, string>;
  reasons?: Record<number, string>;
  enableFeedback?: boolean;
}) {
  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 pt-1">
      {products.map((p) => (
        <div key={p.variantId} className="w-[164px] shrink-0 snap-start sm:w-[180px]">
          <ProductTile
            card={p}
            goalLabel={labels?.[p.variantId]}
            reason={reasons?.[p.variantId]}
            enableFeedback={enableFeedback}
          />
        </div>
      ))}
    </div>
  );
}
