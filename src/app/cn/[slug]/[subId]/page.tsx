import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon, categoryIconName } from "@/components/icons";
import { LocationGate } from "@/components/location-gate";
import { ProductGrid } from "@/components/product";
import { PageHeader } from "@/components/ui";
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
    <div className="space-y-5">
      <nav className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-ink-muted" aria-label="Breadcrumb">
        <Link href="/" className="transition hover:text-forest">
          Home
        </Link>
        <Icon name="chevron-right" className="h-3 w-3" />
        <Link href="/s" className="transition hover:text-forest">
          Shop
        </Link>
        <Icon name="chevron-right" className="h-3 w-3" />
        <span className="text-ink">{parent.name}</span>
      </nav>

      <PageHeader title={current.name} description={`${products.length} item${products.length === 1 ? "" : "s"} available at your nearest store.`} />

      <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
        <aside className="shrink-0 sm:w-52" aria-label="Subcategories">
          <ul className="flex gap-1.5 overflow-x-auto rounded-panel border border-line bg-surface p-1.5 shadow-[var(--shadow-card)] sm:sticky sm:top-24 sm:flex-col sm:overflow-visible sm:p-2">
            {subs.map((s) => {
              const active = s.id === current.id;
              return (
                <li key={s.id} className="shrink-0 sm:shrink">
                  <Link
                    href={`/cn/${parent.slug}/${s.id}`}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-2 rounded-xl p-2 text-left text-[12px] leading-tight transition duration-[var(--duration-fast)] ${
                      active
                        ? "bg-mint font-bold text-deep"
                        : "font-medium text-ink hover:bg-canvas"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        active ? "bg-forest text-lime" : "bg-surface-sunk text-ink-muted"
                      }`}
                    >
                      <Icon name={categoryIconName(s.name)} className="h-4 w-4" />
                    </span>
                    <span className="max-w-24 truncate sm:max-w-none sm:whitespace-normal">{s.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </aside>
        <section className="min-w-0 flex-1">
          <ProductGrid products={products} />
        </section>
      </div>
    </div>
  );
}
