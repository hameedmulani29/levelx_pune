import Link from "next/link";
import { BlockRenderer } from "@/components/blocks";
import { LandingPage } from "@/components/landing-page";
import { LocationGate } from "@/components/location-gate";
import { Icon, goalIconName } from "@/components/icons";
import { ProductRail } from "@/components/product";
import { ProductVisual } from "@/components/product-visual";
import { Badge, Card, ProgressBar, buttonClassName } from "@/components/ui";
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
    <div className="space-y-8 sm:space-y-10">
      {/* Welcome, goal overview and budget snapshot */}
      <section className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div
          className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-[1.75rem] bg-deep p-6 text-white shadow-[var(--shadow-card)] sm:p-8"
          style={{
            backgroundImage:
              "radial-gradient(circle at 88% 12%, rgb(183 243 107 / 0.14) 0%, transparent 42%), radial-gradient(rgb(255 255 255 / 0.06) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 24px 24px",
          }}
        >
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px] font-bold text-white/90">
              <Icon name="map-pin" className="h-3.5 w-3.5 text-lime" />
              {loc.etaMinutes ? `Delivery in ~${loc.etaMinutes} min` : "Live store"} · {loc.label}
            </span>
            <h1 className="text-page-title pt-1">
              {greetingName ? `${timeGreeting()}, ${greetingName}!` : `${timeGreeting()}! Ready to shop smarter?`}
            </h1>
            <p className="max-w-xl text-[14px] font-medium leading-6 text-white/85">{quote}</p>
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-white/65">Your goals</p>
            <div className="flex flex-wrap items-center gap-2">
              {displayGoals.map((g) => {
                const def = GOAL_BY_ID.get(g.goalId);
                const label = g.goalId === "custom" && g.customLabel ? g.customLabel : def?.label ?? g.goalId;
                const searchHint = def?.keywords[0] ?? label;
                return (
                  <Link
                    key={g.goalId}
                    href={`/s?q=${encodeURIComponent(searchHint)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white transition duration-[var(--duration-fast)] hover:bg-white/20"
                  >
                    <Icon name={goalIconName(g.goalId)} className="h-3.5 w-3.5 text-lime" />
                    {label}
                  </Link>
                );
              })}
              {displayGoals.length === 0 && (
                <span className="text-[13px] font-medium text-white/80">
                  Pick your goals to personalize every pick.
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href={user ? "/onboarding" : "/login?mode=signup&next=/onboarding"}
                className={buttonClassName("lime", "sm")}
              >
                <Icon name="target" className="h-3.5 w-3.5" />
                {profile?.preferences.onboardingCompleted ? "Edit goals" : "Set goals"}
              </Link>
              <Link
                href="/s"
                className={buttonClassName(
                  "ghost",
                  "sm",
                  "border border-white/20 bg-white/5 text-white hover:bg-white/15 hover:text-white",
                )}
              >
                Start shopping
                <Icon name="arrow-right" className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Budget Snapshot */}
        <Card className="flex flex-col justify-between rounded-panel p-5 sm:p-6">
          {budget && budget.configured ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-eyebrow capitalize text-ink-muted">{budget.period} budget remaining</p>
                  <p
                    className={`mt-1 text-[2rem] font-extrabold leading-tight tabular-nums ${
                      budget.remaining < 0 ? "text-danger" : "text-deep"
                    }`}
                  >
                    ₹{Math.round(Math.abs(budget.remaining)).toLocaleString("en-IN")}
                    {budget.remaining < 0 && <span className="ml-1.5 text-[14px] font-bold">over</span>}
                  </p>
                  <p className="text-supporting mt-0.5 tabular-nums">
                    ₹{Math.round(budget.spent).toLocaleString("en-IN")} spent of ₹
                    {Math.round(budget.budgetAmount).toLocaleString("en-IN")} ({budget.percentUsed}%)
                  </p>
                </div>
                <Link href="/budget" className={buttonClassName("secondary", "sm", "h-9 px-3")}>
                  Manage
                </Link>
              </div>
              <ProgressBar
                value={Math.min(100, Math.max(0, budget.percentUsed))}
                label="Budget utilization"
                tone={budget.remaining < 0 ? "danger" : budget.percentUsed >= 80 ? "warning" : "brand"}
                className="mt-4"
              />
              <p className="mt-3 text-[12px] font-medium leading-5 text-ink-secondary">{budget.insights[0]}</p>
            </>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <Badge tone="brand">Budget tracker</Badge>
                <h2 className="text-card-title mt-2.5 text-deep">
                  {user ? "Set your grocery budget" : "Make every rupee count"}
                </h2>
                <p className="text-supporting mt-1 leading-5">
                  {user
                    ? "Track spending deterministically from your orders and spot budget-friendly alternatives."
                    : "Sign in to set a weekly or monthly limit, save goals, and track restocks."}
                </p>
              </div>
              <Link
                href={user ? "/budget" : "/login?mode=signup&next=/onboarding"}
                className={buttonClassName("primary", "md", "w-fit")}
              >
                {user ? "Set a budget" : "Get Started"}
                <Icon name="arrow-right" className="h-4 w-4" />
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
            <div className="mb-3 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id={`rec-heading-${section.id}`} className="text-section-title text-deep">
                    {section.title}
                  </h2>
                  {section.personalized && <Badge tone="brand">Personalized</Badge>}
                </div>
                <p className="text-supporting mt-0.5">{section.subtitle}</p>
              </div>
              <Link
                href={section.seeAllHref}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-bold text-forest transition hover:bg-mint"
              >
                {section.id === "you_may_want_again"
                  ? "All orders"
                  : section.id === "within_budget" && recPayload.hasBudget
                    ? "Manage budget"
                    : section.personalized
                      ? "Edit goals"
                      : "Browse all"}
                <Icon name="chevron-right" className="h-3.5 w-3.5" />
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
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-section-title text-deep">You may want again</h2>
              <p className="text-supporting mt-0.5">Quickly reorder items from your actual purchase history.</p>
            </div>
            {user && (
              <Link
                href="/orders"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-bold text-forest transition hover:bg-mint"
              >
                All orders <Icon name="chevron-right" className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <Card variant="soft" className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p className="text-[14px] text-ink-secondary">
              {user
                ? "Your completed purchases will appear here after your first order."
                : "Sign in to see repeat picks based on your past orders."}
            </p>
            <Link
              href={user ? "/s?q=milk" : "/login"}
              className="text-[13px] font-bold text-forest hover:underline"
            >
              {user ? "Browse essentials →" : "Log in →"}
            </Link>
          </Card>
        </section>
      )}

      {/* AI entry point — editorial lavender spotlight */}
      <section className="flex flex-col gap-4 rounded-[1.5rem] border border-lavender-200 bg-gradient-to-r from-lavender-50 via-white to-lavender-50/70 p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-lavender-200 bg-white text-lavender-700 shadow-xs" aria-hidden>
            <Icon name="sparkles" className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-card-title text-deep">Need a plan within your budget?</h2>
              <span className="rounded-full bg-lavender-200/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lavender-700">
                Zuno AI
              </span>
            </div>
            <p className="mt-0.5 text-[13px] leading-5 text-ink-secondary">
              Ask your AI shopping assistant about goals, cheaper alternatives, meal ideas, or restocks.
            </p>
          </div>
        </div>
        <Link href="/assistant" className={buttonClassName("ai-solid", "md", "shrink-0")}>
          <Icon name="sparkles" className="h-4 w-4" />
          Ask Zuno AI
        </Link>
      </section>

      {/* Running low? (real restock reminders only) */}
      {restock.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-section-title text-deep">Running low?</h2>
              <p className="text-supporting mt-0.5">You might be running low on these items based on past orders.</p>
            </div>
            <Link
              href="/restock"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-bold text-forest transition hover:bg-mint"
            >
              Manage all <Icon name="chevron-right" className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {restock.map((r) => (
              <Link
                key={r.id}
                href="/restock"
                className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-mint/70 p-4 transition duration-150 hover:-translate-y-0.5 hover:border-forest"
              >
                <ProductVisual name={r.name} emoji={r.emoji} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-deep">{r.name}</p>
                  <p className="mt-0.5 text-[12px] leading-5 text-ink-secondary">{r.message}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Popular categories & everyday essentials rails */}
      <BlockRenderer blocks={layout.blocks.filter((b) => b.type !== "hero_banner")} />
    </div>
  );
}
