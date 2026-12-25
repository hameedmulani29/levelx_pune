import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon, categoryIconName } from "@/components/icons";
import { LocationGate } from "@/components/location-gate";
import { ProductGrid } from "@/components/product";
import { categoryProducts, getCategories, getLocation } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function CategoryPage({ params }: { params: Promise<{ slug: string; subId: string }> }) {
  const { slug, subId } = await params;
  const loc = await getLocation();
  if (!loc?.storeId) return <LocationGate />;

  const { top, children } = await getCategories();
  const parent = top.find((c) => c.slug === slug);
  if (!parent) notFound();
  const subs = children.get(parent.id) ?? [];
  const current = subs.find((s) => s.id === Number(subId)) ?? subs[0];
  if (!current) notFound();
  const products = await categoryProducts(loc.storeId, current.id);

  return (
    <div className="space-y-4">
      <nav className="text-xs font-medium text-ink-muted" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-forest">
          Home
        </Link>{" "}
        / <Link href="/s" className="hover:text-forest">
          Shop
        </Link>{" "}
        / <span className="text-ink">{parent.name}</span>
      </nav>
      <div className="flex gap-4 sm:gap-6">
        <aside className="w-[88px] shrink-0 sm:w-52" aria-label="Subcategories">
          <ul className="sticky top-24 space-y-1.5 rounded-2xl border border-line bg-white p-1.5 shadow-[var(--shadow-card)] sm:p-2">
            {subs.map((s) => {
              const active = s.id === current.id;
              return (
                <li key={s.id}>
                  <Link
                    href={`/cn/${parent.slug}/${s.id}`}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 flex-col items-center gap-1.5 rounded-xl p-2 text-center text-[11px] leading-tight transition sm:flex-row sm:text-left sm:text-xs ${
                      active
                        ? "bg-brand-50 font-bold text-brand-700 ring-1 ring-brand-200"
                        : "font-medium text-ink hover:bg-canvas"
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? "bg-white text-forest" : "bg-canvas text-ink-muted"}`}>
                      <Icon name={categoryIconName(s.name)} className="h-4 w-4" />
                    </span>
                    <span className="line-clamp-2">{s.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </aside>
        <section className="min-w-0 flex-1">
          <div className="mb-4 flex items-baseline justify-between gap-2 rounded-2xl border border-line bg-white px-4 py-3">
            <h1 className="text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
              {current.name}
            </h1>
            <span className="shrink-0 text-xs font-semibold text-ink-muted">
              {products.length} item{products.length === 1 ? "" : "s"}
            </span>
          </div>
          <ProductGrid products={products} />
        </section>
      </div>
    </div>
  );
}
