"use client";
import Link from "next/link";
import { useState } from "react";
import type { ProductCard as Card } from "@/lib/types";
import { Icon } from "./icons";
import { ProductVisual } from "./product-visual";
import { rupees, useApp, useCart } from "./providers";
import { EmptyState, buttonClassName } from "./ui";
import { DropdownMenu } from "./ui-client";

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
      <span
        className={`${base} inline-flex items-center justify-center rounded-xl border border-line bg-surface-sunk px-2.5 text-[11px] font-semibold text-ink-muted`}
      >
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
        className={buttonClassName("secondary", "sm", `${base} px-3`)}
        aria-label={`Add ${card.name} to cart`}
      >
        Add
      </button>
    );
  }
  return (
    <div
      className={`${base} inline-flex items-center justify-between rounded-xl border border-forest bg-forest px-1 font-extrabold text-white shadow-xs`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button
        type="button"
        aria-label={`Remove one ${card.name}`}
        className="flex h-full items-center justify-center rounded-lg px-2.5 leading-none transition duration-[var(--duration-fast)] hover:bg-white/15 active:scale-90"
        onClick={() => setQty(card, qty - 1)}
      >
        <Icon name="minus" className="h-3.5 w-3.5" />
      </button>
      <span aria-live="polite" className="min-w-4 text-center tabular-nums">
        {qty}
      </span>
      <button
        type="button"
        aria-label={`Add one ${card.name}`}
        className="flex h-full items-center justify-center rounded-lg px-2.5 leading-none transition duration-[var(--duration-fast)] hover:bg-white/15 active:scale-90 disabled:opacity-40"
        disabled={qty >= limit}
        onClick={() => setQty(card, qty + 1)}
      >
        <Icon name="plus" className="h-3.5 w-3.5" />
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
                <Link
                  key={a.card.variantId}
                  href={`/p/${a.card.productId}`}
                  className="block rounded-lg bg-white px-2 py-1.5 text-[11px] font-bold text-deep hover:bg-mint"
                >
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
            className="rounded-lg bg-white px-2 py-1.5 text-[11px] font-bold text-ink-secondary hover:text-deep disabled:opacity-50"
          >
            Undo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group relative flex h-full flex-col rounded-[1.15rem] border border-line bg-surface p-2.5 shadow-[var(--shadow-card)] transition duration-200 ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-[var(--shadow-card-hover)] sm:p-3">
      {enableFeedback && (
        <div className="absolute right-3.5 top-3.5 z-20">
          <DropdownMenu
            triggerLabel={`Feedback for ${card.name}`}
            triggerContent={<Icon name="x" className="h-3.5 w-3.5" />}
            triggerClassName="flex h-7 w-7 items-center justify-center rounded-full border border-line/80 bg-white/95 text-ink-muted shadow-xs backdrop-blur-xs transition duration-[var(--duration-fast)] hover:border-forest/40 hover:text-deep"
            widthClass="w-40"
          >
            {(close) => (
              <>
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">Tell Zuno why</p>
                {FEEDBACK_QUICK_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    role="menuitem"
                    disabled={fbBusy}
                    onClick={() => {
                      close();
                      void sendFeedback(opt.type, opt.label);
                    }}
                    className="block w-full rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-ink hover:bg-mint hover:text-deep disabled:opacity-50"
                  >
                    {opt.label}
                  </button>
                ))}
              </>
            )}
          </DropdownMenu>
        </div>
      )}

      <Link href={`/p/${card.productId}`} className="flex flex-1 flex-col rounded-xl">
        <div className="relative mb-3">
          <ProductVisual
            name={card.name}
            emoji={card.emoji}
            size="card"
            dimmed={card.stock <= 0}
          />
          {off > 0 && (
            <span className="absolute bottom-2 left-2 z-10 rounded-full border border-coral-200/80 bg-white/95 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-coral-700 shadow-xs backdrop-blur-xs">
              {off}% OFF
            </span>
          )}
          {card.stock <= 0 ? (
            <span className="absolute bottom-2 right-2 z-10 rounded-full border border-line bg-white/95 px-2 py-0.5 text-[10px] font-bold text-ink-muted shadow-xs">
              Out of stock
            </span>
          ) : lowStock ? (
            <span className="absolute bottom-2 right-2 z-10 rounded-full border border-sun-200 bg-sun-50/95 px-2 py-0.5 text-[10px] font-bold text-sun-700 shadow-xs">
              Only {card.stock} left
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col px-0.5">
          {goalLabel && (
            <span className="mb-1.5 inline-flex w-fit max-w-full items-center gap-1 truncate rounded-full border border-brand-200 bg-mint/90 px-2 py-0.5 text-[10px] font-bold text-deep">
              <Icon name="target" className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{goalLabel}</span>
            </span>
          )}
          <p className="truncate text-[10px] font-bold uppercase tracking-[0.07em] text-ink-muted">{card.brand}</p>
          <p className="mt-0.5 line-clamp-2 min-h-[2.35rem] text-[13.5px] font-bold leading-[1.2rem] text-ink">
            {card.name}
          </p>
          <p className="mt-1 text-[11.5px] font-medium text-ink-muted">{card.unit}</p>
          {reason && (
            <p className="mt-1.5 line-clamp-3 rounded-lg bg-surface-sunk/70 px-2 py-1 text-[10.5px] leading-4 text-ink-secondary" title={reason}>
              {reason}
            </p>
          )}
        </div>
      </Link>

      {/* Editorial bottom baseline: price directly paired with Add/stepper */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 px-0.5 pt-2.5">
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="text-[15px] font-extrabold tabular-nums text-deep">{rupees(card.price)}</span>
          {off > 0 ? (
            <span className="text-[11px] tabular-nums text-ink-subtle line-through">{rupees(card.mrp)}</span>
          ) : (
            <span className="text-[10px] font-medium text-ink-subtle">Incl. taxes</span>
          )}
        </div>
        <AddButton card={card} />
      </div>
    </div>
  );
}

export function ProductGrid({ products }: { products: Card[] }) {
  if (products.length === 0) {
    return (
      <EmptyState
        icon="search"
        title="No matching products found"
        description="Try adjusting your filters or searching another term."
      />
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
    <div className="-mx-4 flex snap-x gap-3.5 overflow-x-auto px-4 pb-3 pt-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      {products.map((p) => (
        <div key={p.variantId} className="w-[182px] shrink-0 snap-start sm:w-[200px]">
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
