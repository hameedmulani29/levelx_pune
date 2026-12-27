import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { AddButton, ProductRail } from "@/components/product";
import { ProductVisual } from "@/components/product-visual";
import { Badge, Notice, buttonClassName } from "@/components/ui";
import { getCategories, getLocation, getProduct, similarProducts } from "@/lib/catalog";
import { matchesDiet } from "@/lib/goals-config";
import { getVerifiedProductImage } from "@/lib/product-visuals";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const loc = await getLocation();
  const data = await getProduct(loc?.storeId ?? null, id);
  if (!data) notFound();
  const { product, variants, category } = data;
  const { top } = await getCategories();
  const parent = top.find((t) => t.id === category?.parent_id);
  const similar = loc?.storeId ? await similarProducts(loc.storeId, product.category_id, product.id) : [];
  const attrs = Object.entries((product.attributes ?? {}) as Record<string, string>);
  const hasVerifiedPhoto = Boolean(getVerifiedProductImage(product.name));
  const isLikelyVeg = matchesDiet({ name: product.name, brand: product.brand, tags: product.tags }, "veg", []);

  return (
    <div className="space-y-8 sm:space-y-10">
      <nav className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-ink-muted" aria-label="Breadcrumb">
        <Link href="/" className="transition hover:text-forest">
          Home
        </Link>
        <Icon name="chevron-right" className="h-3 w-3" />
        <Link href="/s" className="transition hover:text-forest">
          Shop
        </Link>
        {parent && category && (
          <>
            <Icon name="chevron-right" className="h-3 w-3" />
            <Link href={`/cn/${parent.slug}/${category.id}`} className="transition hover:text-forest">
              {category.name}
            </Link>
          </>
        )}
        <Icon name="chevron-right" className="h-3 w-3" />
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
        {/* Visual */}
        <div className="space-y-2.5 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-panel border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-6">
            <ProductVisual name={product.name} emoji={product.emoji} size="hero" priority />
          </div>
          {!hasVerifiedPhoto && (
            <p className="text-center text-[11px] font-medium text-ink-subtle">
              Product icon preview · verified packaging photo pending
            </p>
          )}
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-col">
          <p className="text-eyebrow text-forest">{product.brand}</p>
          <h1 className="text-page-title mt-1 text-deep">{product.name}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {loc?.etaMinutes && (
              <Badge tone="brand">
                <span className="h-1.5 w-1.5 rounded-full bg-forest" aria-hidden />
                Delivery in ~{loc.etaMinutes} minutes
              </Badge>
            )}
            {!isLikelyVeg && <Badge tone="neutral">Non-veg item</Badge>}
            {category && <Badge tone="neutral">{category.name}</Badge>}
          </div>

          {!loc?.storeId ? (
            <Notice tone="warning" className="mt-6">
              Set your delivery location to see live price and stock availability.
            </Notice>
          ) : variants.length === 0 ? (
            <Notice tone="warning" className="mt-6">
              Currently not stocked at your nearest store.
            </Notice>
          ) : (
            <div className="mt-6 space-y-2.5">
              <p className="text-eyebrow text-ink-muted">Select pack size</p>
              {variants.map((v) => {
                const off = v.mrp > v.price ? Math.round(((v.mrp - v.price) / v.mrp) * 100) : 0;
                return (
                  <div
                    key={v.variantId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-card)] transition duration-150 hover:border-forest/35 sm:flex-nowrap sm:p-4"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-ink">{v.unit}</p>
                      <p className="mt-0.5 flex flex-wrap items-baseline gap-2">
                        <span className="text-[18px] font-extrabold tabular-nums text-deep">₹{v.price}</span>
                        {off > 0 && (
                          <>
                            <span className="text-[12px] tabular-nums text-ink-subtle line-through">MRP ₹{v.mrp}</span>
                            <Badge tone="coral">{off}% OFF</Badge>
                          </>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        Inclusive of all taxes · {v.stock > 0 ? (v.stock <= 3 ? `Only ${v.stock} left` : "In stock") : "Out of stock"}
                      </p>
                    </div>
                    <AddButton card={v} size="lg" />
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-8 space-y-3 border-t border-line pt-6">
            <h2 className="text-card-title text-deep">Product details</h2>
            <p className="text-[14px] leading-6 text-ink-secondary">{product.description}</p>
            {attrs.length > 0 && (
              <dl className="grid grid-cols-2 gap-3 pt-2">
                {attrs.map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-line bg-surface-sunk p-3">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                      {k.replace(/_/g, " ")}
                    </dt>
                    <dd className="mt-0.5 text-[14px] font-semibold text-ink">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {loc?.storeId && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/s" className={buttonClassName("ghost", "sm")}>
                <Icon name="arrow-right" className="h-3.5 w-3.5 rotate-180" />
                Continue shopping
              </Link>
              <Link href="/assistant" className={buttonClassName("ai", "sm")}>
                <Icon name="sparkles" className="h-3.5 w-3.5" />
                Ask AI about this basket
              </Link>
            </div>
          )}
        </div>
      </div>

      {similar.length > 0 && (
        <section>
          <h2 className="text-section-title mb-3 text-deep">Related products</h2>
          <ProductRail products={similar} />
        </section>
      )}
    </div>
  );
}
