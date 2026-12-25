"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Icon, categoryIconName, goalIconName } from "@/components/icons";
import { LocationGate } from "@/components/location-gate";
import { ProductGrid, ProductRail } from "@/components/product";
import { useApp } from "@/components/providers";
import { Badge, Notice, Skeleton } from "@/components/ui";
import { GOAL_DEFINITIONS } from "@/lib/goals-config";
import type { ProductCard } from "@/lib/types";

interface DiscoverData {
  categories: { name: string; emoji: string; href: string }[];
  affordable: ProductCard[];
  rails: { title: string; seeAllHref?: string; products: ProductCard[] }[];
}

interface Result {
  mode: "keyword" | "ai";
  answer: string | null;
  groups: { term: string; products: ProductCard[] }[];
}

type SortKey = "relevance" | "price_asc" | "price_desc";
type PriceCap = 0 | 50 | 100 | 200;

export default function SearchPage() {
  return (
    <Suspense>
      <Search />
    </Suspense>
  );
}

function Search() {
  const q = useSearchParams().get("q") ?? "";
  const { location, aiEnabled } = useApp();
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("relevance");
  const [priceCap, setPriceCap] = useState<PriceCap>(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);

  const [discover, setDiscover] = useState<DiscoverData | null>(null);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  useEffect(() => {
    if (q || !location?.storeId) return;
    setDiscoverLoading(true);
    setDiscoverError(null);
    fetch("/api/discover")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load catalog");
        setDiscover(d);
      })
      .catch((e) => setDiscoverError((e as Error).message))
      .finally(() => setDiscoverLoading(false));
  }, [q, location?.storeId]);

  useEffect(() => {
    if (!q || !location?.storeId) return;
    setLoading(true);
    setError(null);
    fetch("/api/ai/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ q }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Search failed");
        setResult(d);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [q, location?.storeId]);

  const activeFilterCount =
    (priceCap > 0 ? 1 : 0) + (inStockOnly ? 1 : 0) + (discountedOnly ? 1 : 0) + (sort !== "relevance" ? 1 : 0);

  function clearFilters() {
    setSort("relevance");
    setPriceCap(0);
    setInStockOnly(false);
    setDiscountedOnly(false);
  }

  const filteredGroups = useMemo(() => {
    if (!result) return [];
    return result.groups.map((g) => {
      let list = [...g.products];
      if (priceCap > 0) list = list.filter((p) => p.price <= priceCap);
      if (inStockOnly) list = list.filter((p) => p.stock > 0);
      if (discountedOnly) list = list.filter((p) => p.mrp > p.price);
      if (sort === "price_asc") list.sort((a, b) => a.price - b.price);
      if (sort === "price_desc") list.sort((a, b) => b.price - a.price);
      return { term: g.term, products: list };
    });
  }, [result, sort, priceCap, inStockOnly, discountedOnly]);

  if (!location?.storeId) return <LocationGate />;
  if (!q) {
    return (
      <div className="space-y-8">
        <section className="space-y-2">
          <Badge tone="brand">Shop catalog</Badge>
          <h1 className="text-page-title text-deep">Discover groceries &amp; essentials</h1>
          <p className="text-supporting max-w-2xl">
            {aiEnabled
              ? 'Use the search bar above to find items or describe what you need (like “high protein under ₹300”), or browse live store categories below.'
              : "Browse live in-stock categories and essentials from your nearest store, or search in the bar above."}
          </p>
        </section>

        {/* Goal-oriented quick discovery */}
        <section className="space-y-2.5">
          <h2 className="text-section-title text-deep">Shop by goal</h2>
          <div className="flex flex-wrap gap-2">
            {GOAL_DEFINITIONS.filter((g) => g.id !== "custom").map((g) => (
              <Link
                key={g.id}
                href={`/s?q=${encodeURIComponent(g.keywords[0] ?? g.label)}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[13px] font-bold text-ink shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest hover:bg-mint"
              >
                <Icon name={goalIconName(g.id)} className="h-4 w-4 text-forest" />
                {g.label}
              </Link>
            ))}
          </div>
        </section>

        {discoverError && <Notice tone="danger">{discoverError}</Notice>}

        {discoverLoading && (
          <div className="space-y-5" role="status">
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-2xl" />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-64 rounded-2xl" />
              ))}
            </div>
          </div>
        )}

        {!discoverLoading && discover && (
          <>
            {discover.categories.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-section-title text-deep">Browse categories</h2>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10">
                  {discover.categories.map((c) => (
                    <Link
                      key={c.href}
                      href={c.href}
                      className="group flex flex-col items-center gap-2 rounded-2xl border border-line bg-white px-2 py-3 text-center shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest/40 hover:bg-mint/50"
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
            )}

            {discover.affordable.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-section-title text-deep">Budget-friendly picks</h2>
                    <p className="text-supporting mt-0.5">Real in-stock essentials currently under ₹99 near you.</p>
                  </div>
                </div>
                <ProductRail products={discover.affordable} />
              </section>
            )}

            {discover.rails.map((rail) => (
              <section key={rail.title} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-section-title text-deep">{rail.title}</h2>
                  {rail.seeAllHref && (
                    <Link href={rail.seeAllHref} className="text-[13px] font-bold text-forest hover:underline">
                      See all ›
                    </Link>
                  )}
                </div>
                <ProductRail products={rail.products} />
              </section>
            ))}
          </>
        )}
      </div>
    );
  }

  const totalCount = filteredGroups.reduce((sum, g) => sum + g.products.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-deep">Results for “{q}”</h1>
          {!loading && result && (
            <p className="text-supporting mt-1">
              {totalCount} matching product{totalCount === 1 ? "" : "s"}
              {activeFilterCount > 0 && ` · ${activeFilterCount} filter${activeFilterCount === 1 ? "" : "s"} active`}
            </p>
          )}
        </div>
        {result?.mode === "ai" && <Badge tone="ai">AI-parsed search</Badge>}
      </div>

      {/* Real catalog filter & sort controls */}
      {!loading && result && result.groups.some((g) => g.products.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow-card)]">
                    <label className="flex items-center gap-2 pl-1 text-[12px] font-bold text-ink-secondary">
            <span>Sort</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-9 rounded-xl border border-line bg-surface-sunk px-2.5 text-[12px] font-bold text-ink outline-none focus:border-forest"
            >
              <option value="relevance">Relevance</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-[12px] font-bold text-ink-secondary">
            <span>Price</span>
            <select
              value={priceCap}
              onChange={(e) => setPriceCap(Number(e.target.value) as PriceCap)}
              className="h-9 rounded-xl border border-line bg-surface-sunk px-2.5 text-[12px] font-bold text-ink outline-none focus:border-forest"
            >
              <option value={0}>All prices</option>
              <option value={50}>Under ₹50</option>
              <option value={100}>Under ₹100</option>
              <option value={200}>Under ₹200</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setInStockOnly((v) => !v)}
            aria-pressed={inStockOnly}
            className={`h-9 rounded-xl border px-3 text-[12px] font-bold transition ${
              inStockOnly
                ? "border-forest bg-mint text-deep"
                : "border-line bg-white text-ink-secondary hover:border-forest/40"
            }`}
          >
            In stock only
          </button>

          <button
            type="button"
            onClick={() => setDiscountedOnly((v) => !v)}
            aria-pressed={discountedOnly}
            className={`h-9 rounded-xl border px-3 text-[12px] font-bold transition ${
              discountedOnly
                ? "border-forest bg-mint text-deep"
                : "border-line bg-white text-ink-secondary hover:border-forest/40"
            }`}
          >
            On offer
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto h-9 rounded-xl px-3 text-[12px] font-bold text-coral-700 hover:bg-coral-50"
            >
              Clear all ({activeFilterCount})
            </button>
          )}
        </div>
      )}

      {loading && (
        <div className="space-y-4" role="status">
          <p className="text-[14px] font-medium text-ink-muted">
            {q.split(/\s+/).length > 2 && aiEnabled ? "Understanding your request and checking store stock…" : "Searching your nearest store…"}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-64 rounded-2xl" />
            ))}
          </div>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}

      {!loading && result?.answer && (
        <Notice tone="ai">
          <span className="mr-1.5 text-[10px] font-extrabold uppercase tracking-wider">AI summary:</span>
          {result.answer}
        </Notice>
      )}

      {!loading &&
        result &&
        (totalCount === 0 ? (
          <div className="space-y-3">
            <ProductGrid products={[]} />
            {activeFilterCount > 0 && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[13px] font-bold text-forest hover:underline"
                >
                  Clear filters to see all matches
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {filteredGroups
              .filter((g) => g.products.length > 0)
              .map((g) => (
                <section key={g.term}>
                  {result.mode === "ai" && (
                    <h2 className="text-section-title mb-3 capitalize text-deep">{g.term}</h2>
                  )}
                  <ProductGrid products={g.products} />
                </section>
              ))}
          </div>
        ))}
    </div>
  );
}
