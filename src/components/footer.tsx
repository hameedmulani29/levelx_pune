import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { BrandMark } from "./ui";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-white">
      <div className="mx-auto max-w-7xl px-4 pb-28 pt-12 sm:px-6 md:pb-12 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex">
              <BrandMark size="md" />
            </Link>
            <p className="max-w-xs text-sm leading-6 text-ink-muted">
              {APP_TAGLINE} Goal-based groceries, honest budget tracking, and smart restock reminders from your nearest store.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-forest" /> Live store ETA
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink-secondary">
                Live store stock
              </span>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold text-ink">Shop</h3>
            <ul className="space-y-2 text-sm text-ink-muted">
              <li>
                <Link href="/s?q=milk" className="transition duration-[var(--duration-fast)] hover:text-deep">
                  Milk &amp; Dairy
                </Link>
              </li>
              <li>
                <Link href="/s?q=fruits" className="transition duration-[var(--duration-fast)] hover:text-deep">
                  Fruits &amp; Vegetables
                </Link>
              </li>
              <li>
                <Link href="/s?q=snacks" className="transition duration-[var(--duration-fast)] hover:text-deep">
                  Snacks &amp; Beverages
                </Link>
              </li>
              <li>
                <Link href="/s?q=breakfast" className="transition duration-[var(--duration-fast)] hover:text-deep">
                  Breakfast Essentials
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold text-ink">Your Account</h3>
            <ul className="space-y-2 text-sm text-ink-muted">
              <li>
                <Link href="/onboarding" className="transition hover:text-forest">
                  Goals &amp; Preferences
                </Link>
              </li>
              <li>
                <Link href="/assistant" className="transition hover:text-forest">
                  AI Assistant
                </Link>
              </li>
              <li>
                <Link href="/budget" className="transition hover:text-forest">
                  Budget Tracker
                </Link>
              </li>
              <li>
                <Link href="/restock" className="transition hover:text-forest">
                  Smart Restock
                </Link>
              </li>
              <li>
                <Link href="/orders" className="transition hover:text-forest">
                  Orders
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold text-ink">{APP_NAME} Promise</h3>
            <ul className="space-y-2 text-sm text-ink-muted">
              <li>Verified store-level inventory &amp; prices</li>
              <li>Smart substitutes when items sell out</li>
              <li>Cancel anytime before packing starts</li>
              <li>Authenticated AI support for order help</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-line pt-6 text-xs text-ink-muted sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {APP_NAME}. Built with Next.js, SQLite &amp; LangGraph.</p>
          <p>Demo environment: payments, stores, and delivery ETAs are simulated.</p>
        </div>
      </div>
    </footer>
  );
}
