"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Icon, categoryIconName, goalIconName } from "@/components/icons";
import { LocationGate } from "@/components/location-gate";
import { ProductGrid, ProductRail } from "@/components/product";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, Notice, PageHeader, Select, Skeleton } from "@/components/ui";
import { Tabs } from "@/components/ui-client";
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
type PriceCap = "0" | "50" | "100" | "200";

const PRICE_TABS: { id: PriceCap; label: string }[] = [
  { id: "0", label: "All prices" },
  { id: "50", label: "Under ₹50" },
  { id: "100", label: "Under ₹100" },
  { id: "200", label: "Under ₹200" },
];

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
  const [priceCap, setPriceCap] = useState<PriceCap>("0");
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

  const cap = Number(priceCap) as 0 | 50 | 100 | 200;
  const activeFilterCount =
    (cap > 0 ? 1 : 0) + (inStockOnly ? 1 : 0) + (discountedOnly ? 1 : 0) + (sort !== "relevance" ? 1 : 0);

  function clearFilters() {
    setSort("relevance");
    setPriceCap("0");
    setInStockOnly(false);
    setDiscountedOnly(false);
  }

  const filteredGroups = useMemo(() => {
    if (!result) return [];
    return result.groups.map((g) => {
      let list = [...g.products];
      if (cap > 0) list = list.filter((p) => p.price <= cap);
      if (inStockOnly) list = list.filter((p) => p.stock > 0);
      if (discountedOnly) list = list.filter((p) => p.mrp > p.price);
      if (sort === "price_asc") list.sort((a, b) => a.price - b.price);
      if (sort === "price_desc") list.sort((a, b) => b.price - a.price);
      return { term: g.term, products: list };
    });
  }, [result, sort, cap, inStockOnly, discountedOnly]);

  if (!location?.storeId) return <LocationGate />;
  if (!q) {
    return (
      <div className="space-y-8 sm:space-y-10">
        <PageHeader
          eyebrow={<Badge tone="brand">Shop catalog</Badge>}
          title="Discover groceries & essentials"
          description={
            aiEnabled
              ? 'Use the search bar above to find items or describe what you need (like “high protein under ₹300”), or browse live store categories below.'
              : "Browse live in-stock categories and essentials from your nearest store, or search in the bar above."
          }
        />

        {/* Goal-oriented quick discovery */}
        <section className="space-y-3">
          <h2 className="text-section-title text-deep">Shop by goal</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {GOAL_DEFINITIONS.filter((g) => g.id !== "custom").map((g) => (
              <Link
                key={g.id}
                href={`/s?q=${encodeURIComponent(g.keywords[0] ?? g.label)}`}
                className="flex min-h-12 items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[13px] font-bold text-ink shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest/35 hover:bg-mint/40"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint text-forest">
                  <Icon name={goalIconName(g.id)} className="h-4 w-4" />
                </span>
                <span className="min-w-0 truncate">{g.label}</span>
              </Link>
            ))}
          </div>
        </section>

        {discoverError && <Notice tone="danger">{discoverError}</Notice>}

        {discoverLoading && (
          <div className="space-y-5" role="status" aria-label="Loading catalog">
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
                      className="group flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-2 py-3 text-center shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 hover:border-forest/40 hover:bg-mint/40"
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
              <section className="space-y-2">
                <div>
                  <h2 className="text-section-title text-deep">Budget-friendly picks</h2>
                  <p className="text-supporting mt-0.5">Real in-stock essentials currently under ₹99 near you.</p>
                </div>
                <ProductRail products={discover.affordable} />
              </section>
            )}

            {discover.rails.map((rail) => (
              <section key={rail.title}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-section-title text-deep">{rail.title}</h2>
                  {rail.seeAllHref && (
                    <Link
                      href={rail.seeAllHref}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-bold text-forest transition hover:bg-mint"
                    >
                      See all <Icon name="chevron-right" className="h-3.5 w-3.5" />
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
  const hasAnyProducts = Boolean(result?.groups.some((g) => g.products.length > 0));

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Results for “${q}”`}
        description={
          !loading && result
            ? `${totalCount} matching product${totalCount === 1 ? "" : "s"}${
                activeFilterCount > 0 ? ` · ${activeFilterCount} filter${activeFilterCount === 1 ? "" : "s"} active` : ""
              }`
            : "Checking live stock at your nearest store."
        }
        actions={result?.mode === "ai" ? <Badge tone="ai">AI-parsed search</Badge> : undefined}
      />

      {/* Real catalog filter & sort controls */}
      {!loading && result && hasAnyProducts && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <label className="flex min-w-40 flex-col gap-1">
              <span className="text-label text-ink-secondary">Sort</span>
              <Select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="h-11 text-[13px] font-bold"
              >
                <option value="relevance">Relevance</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </Select>
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-label text-ink-secondary">Price</span>
              <Tabs
                tabs={PRICE_TABS}
                value={priceCap}
                onChange={setPriceCap}
                label="Filter by price"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInStockOnly((v) => !v)}
                aria-pressed={inStockOnly}
                className={`h-9 rounded-xl border px-3 text-[12px] font-bold transition duration-[var(--duration-fast)] ${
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
                className={`h-9 rounded-xl border px-3 text-[12px] font-bold transition duration-[var(--duration-fast)] ${
                  discountedOnly
                    ? "border-forest bg-mint text-deep"
                    : "border-line bg-white text-ink-secondary hover:border-forest/40"
                }`}
              >
                On offer
              </button>
            </div>

            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="ml-auto text-coral-700 hover:bg-coral-50 hover:text-coral-700">
                Clear all ({activeFilterCount})
              </Button>
            )}
          </div>
        </Card>
      )}

      {loading && (
        <div className="space-y-4" role="status">
          <p className="text-[14px] font-medium text-ink-muted">
            {q.split(/\s+/).length > 2 && aiEnabled
              ? "Understanding your request and checking store stock…"
              : "Searching your nearest store…"}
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
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters to see all matches
                </Button>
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
