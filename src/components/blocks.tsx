"use client";
import Link from "next/link";
import type { Block } from "@/lib/blocks";
import { APP_NAME } from "@/lib/config";
import { Icon, categoryIconName } from "./icons";
import { ProductGrid, ProductRail } from "./product";
import { useApp } from "./providers";
import { Notice, buttonClassName } from "./ui";

const tones = {
  green: "bg-forest text-white",
  yellow: "bg-warning-50 text-ink border border-warning-200",
  blue: "bg-info-50 text-ink border border-info-200",
} as const;

export function BlockRenderer({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-8 sm:space-y-10">
      {blocks.map((b) => {
        switch (b.type) {
          case "hero_banner":
            return (
              <section key={b.id} className="space-y-3">
                <div className={`relative overflow-hidden rounded-panel ${tones[b.data.tone]} p-6 shadow-xs sm:p-10`}>
                  <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                    <div className="max-w-xl">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold tracking-wide ${
                          b.data.tone === "green" ? "bg-white/15 text-white" : "bg-white text-ink"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${b.data.tone === "green" ? "bg-lime" : "bg-forest"}`} />
                        Express store delivery
                      </span>
                      <h1 className="mt-3 text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-4xl">
                        {b.data.title}
                      </h1>
                      <p
                        className={`mt-2.5 text-[14px] leading-6 sm:text-[15px] ${
                          b.data.tone === "green" ? "text-white/90" : "text-ink-secondary"
                        }`}
                      >
                        {b.data.subtitle}
                      </p>
                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        {b.data.cta && (
                          <Link
                            href={b.data.cta.href}
                            className={buttonClassName(
                              b.data.tone === "green" ? "outline" : "primary",
                              "md",
                              b.data.tone === "green" ? "border-white bg-white text-deep hover:bg-mint" : "",
                            )}
                          >
                            {b.data.cta.label}
                          </Link>
                        )}
                        <Link
                          href="/s?q=fruits"
                          className={buttonClassName(
                            "ghost",
                            "md",
                            b.data.tone === "green"
                              ? "border border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                              : "border border-line bg-white text-ink hover:border-forest/40",
                          )}
                        >
                          Browse fresh produce
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Compact trust strip — honest product guarantees only */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[
                    { label: "Dark-store speed", sub: "Packed locally near you" },
                    { label: "Live stock & MRP", sub: "Priced by the server" },
                    { label: "Smart substitutes", sub: "Only swapped with approval" },
                    { label: "Easy cancellation", sub: "Cancel before packing" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
                      <p className="text-[12px] font-bold text-ink">{item.label}</p>
                      <p className="text-[11px] text-ink-muted">{item.sub}</p>
                    </div>
                  ))}
                </div>
              </section>
            );
          case "ai_promo":
            return <AiPromo key={b.id} title={b.data.title} examples={b.data.examples} />;
          case "category_grid":
            return (
              <section key={b.id}>
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="text-section-title text-deep">{b.data.title}</h2>
                </div>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10">
                  {b.data.items.map((c) => (
                    <Link
                      key={c.href}
                      href={c.href}
                      className="group flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-3 text-center shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest/35 hover:bg-mint/30"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-sunk text-forest transition-colors duration-150 group-hover:bg-mint">
                        <Icon name={categoryIconName(c.name)} className="h-5 w-5" />
                      </span>
                      <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-ink">
                        {c.name}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            );
          case "product_rail":
            return (
              <section key={b.id}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-section-title text-deep">{b.data.title}</h2>
                  {b.data.seeAllHref && (
                    <Link
                      href={b.data.seeAllHref}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-bold text-forest transition hover:bg-mint"
                    >
                      See all <Icon name="chevron-right" className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
                <ProductRail products={b.data.products} />
              </section>
            );
          case "product_grid":
            return (
              <section key={b.id}>
                {b.data.title && <h2 className="text-section-title mb-3 text-deep">{b.data.title}</h2>}
                <ProductGrid products={b.data.products} />
              </section>
            );
          case "notice":
            return (
              <Notice key={b.id} tone={b.data.tone === "warning" ? "warning" : "info"}>
                {b.data.text}
              </Notice>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

function AiPromo({ title, examples }: { title: string; examples: string[] }) {
  const { openPanel, setPendingPrompt } = useApp();
  return (
    <section className="rounded-panel border border-lavender-200 bg-lavender-50 p-5 sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-lavender-200 bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-lavender-700">
            <Icon name="sparkles" className="h-3 w-3" />
            {APP_NAME} AI Assistant
          </div>
          <h2 className="text-section-title text-deep">{title}</h2>
          <p className="text-[14px] leading-6 text-ink-secondary">
            Plan recipes, stay within a budget, or find verified in-stock substitutes from your nearest store.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {examples.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  setPendingPrompt(e);
                  openPanel("chat");
                }}
                className="min-h-9 rounded-xl border border-lavender-200 bg-white px-3.5 py-1.5 text-left text-[12px] font-semibold text-ink transition duration-[var(--duration-fast)] hover:border-lavender hover:bg-lavender-50 hover:text-lavender-700"
              >
                “{e}”
              </button>
            ))}
          </div>
        </div>
        <Link href="/assistant" className={buttonClassName("ai", "md", "shrink-0")}>
          <Icon name="sparkles" className="h-4 w-4" />
          Open AI Assistant
        </Link>
      </div>
    </section>
  );
}
