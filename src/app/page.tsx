import Link from "next/link";
import { BlockRenderer } from "@/components/blocks";
import { LandingPage } from "@/components/landing-page";
import { LocationGate } from "@/components/location-gate";
import { Icon, goalIconName } from "@/components/icons";
import { ProductRail } from "@/components/product";
import { ProductVisual } from "@/components/product-visual";
import { Badge, Card } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { getBudgetSummary } from "@/lib/budget";
import { getLocation } from "@/lib/catalog";
import { getUserProfileBundle } from "@/lib/goals";
import { GOAL_BY_ID, pickMotivationalMessage } from "@/lib/goals-config";
import { homeLayout } from "@/lib/layouts";
import { buildRecommendationSections } from "@/lib/recommendations";
import { getRestockReminders } from "@/lib/replenishment";

export const dynamic = "force-dynamic";

function timeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function Home() {
  const [loc, user] = await Promise.all([getLocation(), currentUser().catch(() => null)]);
  if (!loc?.storeId) {
    if (!user) return <LandingPage />;
    return <LocationGate />;
  }

  const profile = user ? getUserProfileBundle(user.id) : null;
  const budget = user ? getBudgetSummary(user.id) : null;
  const restock = user ? getRestockReminders(user.id).filter((r) => r.due).slice(0, 4) : [];

  const displayGoals = profile?.goals.length ? profile.goals : [];

  const recPayload = buildRecommendationSections(loc.storeId, user?.id ?? null);
  const layout = await homeLayout(loc.storeId, loc.etaMinutes);

  const greetingName = user?.name || user?.email?.split("@")[0] || null;
  const quote = pickMotivationalMessage(user ? user.email.length : 1, budget ? budget.remaining >= 0 : false);

  return (
    <div className="space-y-10">
      {/* Section 1 & 2 — Welcome Header + Goal Overview + Section 3 — Budget Snapshot */}
      <section className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex flex-col justify-between gap-5 rounded-3xl bg-forest p-6 text-white shadow-[var(--shadow-card)] sm:p-8">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-white/85">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                <span className="h-2 w-2 rounded-full bg-lime" aria-hidden />
                {loc.etaMinutes ? `Delivery in ~${loc.etaMinutes} min · ${loc.label}` : loc.label}
              </span>
            </div>
            <h1 className="text-page-title pt-1">
              {greetingName ? `${timeGreeting()}, ${greetingName}!` : `${timeGreeting()}! Ready to shop smarter?`}
            </h1>
            <p className="text-[15px] font-medium text-white/90">
              {quote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {displayGoals.map((g) => {
              const def = GOAL_BY_ID.get(g.goalId);
              const label = g.goalId === "custom" && g.customLabel ? g.customLabel : def?.label ?? g.goalId;
              const searchHint = def?.keywords[0] ?? label;
              return (
                <Link
                  key={g.goalId}
                  href={`/s?q=${encodeURIComponent(searchHint)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-[12px] font-bold text-white transition hover:bg-white/25"
                >
                  <Icon name={goalIconName(g.goalId)} className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
            {displayGoals.length === 0 && (
              <span className="text-[12px] font-medium text-white/85">
                Pick your goals to personalize every pick.
              </span>
            )}
            <Link
              href={user ? "/onboarding" : "/login?mode=signup&next=/onboarding"}
              className="inline-flex items-center rounded-lg bg-lime px-3.5 py-1.5 text-[12px] font-extrabold text-deep transition hover:bg-lime-hover"
            >
              {profile?.preferences.onboardingCompleted ? "Edit goals" : "Set goals"}
            </Link>
            <Link
              href="/assistant"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white transition hover:bg-white/20"
            >
              <Icon name="sparkles" className="h-3.5 w-3.5" />
              Ask Zuno AI
            </Link>
          </div>
        </div>

        {/* Budget Snapshot */}
        <Card className="flex flex-col justify-between rounded-3xl p-6">
          {budget && budget.configured ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted capitalize">
                    {budget.period} budget remaining
                  </p>
                  <p className={`mt-1 text-[2rem] font-extrabold leading-tight tabular-nums ${budget.remaining < 0 ? "text-danger" : "text-deep"}`}>
                    ₹{Math.round(Math.abs(budget.remaining)).toLocaleString("en-IN")}
                    {budget.remaining < 0 && <span className="ml-1.5 text-[14px] font-bold">over</span>}
                  </p>
                  <p className="text-supporting mt-0.5 tabular-nums">
                    ₹{Math.round(budget.spent).toLocaleString("en-IN")} spent of ₹{Math.round(budget.budgetAmount).toLocaleString("en-IN")} ({budget.percentUsed}%)
                  </p>
                </div>
                <Link href="/budget" className="rounded-xl bg-mint px-3 py-1.5 text-[12px] font-bold text-deep transition hover:bg-brand-100">
                  Manage
                </Link>
              </div>
              <div
                className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-surface-sunk"
                role="progressbar"
                aria-label="Budget utilization"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, Math.max(0, budget.percentUsed))}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    budget.remaining < 0 ? "bg-danger" : budget.percentUsed >= 80 ? "bg-warning-solid" : "bg-forest"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, budget.percentUsed))}%` }}
                />
              </div>
              <p className="mt-3 text-[12px] font-medium text-ink-secondary">{budget.insights[0]}</p>
            </>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <Badge tone="brand">Budget tracker</Badge>
                <h2 className="text-card-title mt-2.5 text-deep">
                  {user ? "Set your grocery budget" : "Make every rupee count"}
                </h2>
                <p className="text-supporting mt-1">
                  {user
                    ? "Track spending deterministically from your orders and spot budget-friendly alternatives."
                    : "Sign in to set a weekly or monthly limit, save goals, and track restocks."}
                </p>
              </div>
              <Link
                href={user ? "/budget" : "/login?mode=signup&next=/onboarding"}
                className="inline-flex h-11 w-fit items-center rounded-xl bg-forest px-5 text-[13px] font-bold text-white transition hover:bg-deep"
              >
                {user ? "Set a budget →" : "Get Started →"}
              </Link>
            </div>
          )}
        </Card>
      </section>

      {/* Personalized recommendation sections (deduplicated & evidence-backed) */}
      {recPayload.sections.map((section) => {
        const labels: Record<number, string> = {};
        const reasons: Record<number, string> = {};
        for (const item of section.items) {
          labels[item.card.variantId] = item.badge;
          reasons[item.card.variantId] = item.explanation;
        }
        return (
          <section key={section.id} aria-labelledby={`rec-heading-${section.id}`}>
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id={`rec-heading-${section.id}`} className="text-section-title text-deep">
                    {section.title}
                  </h2>
                  {section.personalized && (
                    <Badge tone="brand">Personalized</Badge>
                  )}
                </div>
                <p className="text-supporting mt-0.5">{section.subtitle}</p>
              </div>
              <Link href={section.seeAllHref} className="shrink-0 text-[13px] font-bold text-forest hover:underline">
                {section.id === "you_may_want_again"
                  ? "All orders ›"
                  : section.id === "within_budget" && recPayload.hasBudget
                    ? "Manage budget ›"
                    : section.personalized
                      ? "Edit goals ›"
                      : "Browse all ›"}
              </Link>
            </div>
            <ProductRail
              products={section.items.map((item) => item.card)}
              labels={labels}
              reasons={reasons}
              enableFeedback={Boolean(user)}
            />
          </section>
        );
      })}

      {/* Prompt for users without purchase history when repeat rail is not shown */}
      {!recPayload.hasPurchaseHistory && (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-section-title text-deep">You may want again</h2>
              <p className="text-supporting mt-0.5">Quickly reorder items from your actual purchase history.</p>
            </div>
            {user && (
              <Link href="/orders" className="shrink-0 text-[13px] font-bold text-forest hover:underline">
                All orders ›
              </Link>
            )}
          </div>
          <Card variant="soft" className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p className="text-[14px] text-ink-secondary">
              {user
                ? "Your completed purchases will appear here after your first order."
                : "Sign in to see repeat picks based on your past orders."}
            </p>
            <Link href={user ? "/s?q=milk" : "/login"} className="text-[13px] font-bold text-forest hover:underline">
              {user ? "Browse essentials →" : "Log in →"}
            </Link>
          </Card>
        </section>
      )}

      {/* Section 8 — Running low? (real restock reminders only) */}
      {restock.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-section-title text-deep">Running low?</h2>
            <Link href="/restock" className="text-[13px] font-bold text-forest hover:underline">
              Manage all ›
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {restock.map((r) => (
              <Link
                key={r.id}
                href="/restock"
                className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-mint p-4 transition duration-150 hover:border-forest"
              >
                <ProductVisual name={r.name} emoji={r.emoji} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-deep">{r.name}</p>
                  <p className="mt-0.5 text-[12px] text-ink-secondary">{r.message}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Section 9 — Popular categories & everyday essentials rails */}
      <BlockRenderer blocks={layout.blocks.filter((b) => b.type !== "hero_banner")} />
    </div>
  );
}
