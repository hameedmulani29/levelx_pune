import Link from "next/link";
import { notFound } from "next/navigation";
import { AddButton, ProductRail } from "@/components/product";
import { ProductVisual } from "@/components/product-visual";
import { Badge, Notice } from "@/components/ui";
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
    <div className="space-y-12">
      <div className="grid gap-8 rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-8 md:grid-cols-2">
        <div className="space-y-2">
          <ProductVisual name={product.name} emoji={product.emoji} size="hero" priority />
          {!hasVerifiedPhoto && (
            <p className="text-center text-[11px] font-medium text-ink-subtle">
              Product icon preview · verified packaging photo pending
            </p>
          )}
        </div>

        <div className="flex flex-col">
          <nav className="mb-3 text-[12px] font-semibold text-ink-muted" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-forest">Home</Link>
            {parent && category && (
              <>
                {" / "}
                <Link href={`/cn/${parent.slug}/${category.id}`} className="hover:text-forest">
                  {category.name}
                </Link>
              </>
            )}
            {" / "}
            <span className="text-ink">{product.name}</span>
          </nav>

          <p className="text-[12px] font-extrabold uppercase tracking-wider text-forest">{product.brand}</p>
          <h1 className="text-page-title mt-1 text-deep">{product.name}</h1>

          {loc?.etaMinutes && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="brand">
                <span className="h-1.5 w-1.5 rounded-full bg-forest" aria-hidden />
                Delivery in ~{loc.etaMinutes} minutes
              </Badge>
              {!isLikelyVeg && <Badge tone="neutral">Non-veg item</Badge>}
            </div>
          )}

          {!loc?.storeId ? (
            <Notice tone="warning" className="mt-6">
              Set your delivery location to see live price and stock availability.
            </Notice>
          ) : variants.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-line bg-surface-sunk p-4 text-[14px] font-medium text-ink-muted">
              Currently not stocked at your nearest store.
            </p>
          ) : (
            <div className="mt-6 space-y-2.5">
              <p className="text-[12px] font-bold uppercase tracking-wider text-ink-muted">Select pack size</p>
              {variants.map((v) => {
                const off = v.mrp > v.price ? Math.round(((v.mrp - v.price) / v.mrp) * 100) : 0;
                return (
                  <div
                    key={v.variantId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-sunk/60 p-3.5 transition duration-150 hover:border-forest/40"
                  >
                    <div>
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
                      <p className="text-[11px] text-ink-muted">Inclusive of all taxes</p>
                    </div>
                    <AddButton card={v} size="lg" />
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-8 space-y-3 border-t border-line pt-6 text-[14px]">
            <h2 className="text-card-title text-deep">Product details</h2>
            <p className="leading-6 text-ink-secondary">{product.description}</p>
            {attrs.length > 0 && (
              <dl className="grid grid-cols-2 gap-3 pt-2">
                {attrs.map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-surface-sunk p-3">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                      {k.replace(/_/g, " ")}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-ink">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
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
