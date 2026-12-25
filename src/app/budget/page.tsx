"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { rupees, useApp } from "@/components/providers";
import { Badge, Button, EmptyState, Field, Input, Notice, Skeleton } from "@/components/ui";
import type { BudgetSummary } from "@/lib/budget";
import type { WarningLevel } from "@/lib/finance/insights";

const CATEGORY_BUDGET_KEYS = [
  "Dairy, Bread & Eggs",
  "Fruits & Vegetables",
  "Atta, Rice & Dal",
  "Snacks & Munchies",
  "Tea, Coffee & Breakfast",
  "Instant & Frozen Food",
  "Personal Care",
  "Cleaning & Household",
];

function warningTone(level: WarningLevel): "info" | "warning" | "danger" | "success" {
  if (level === "exceeded") return "danger";
  if (level === "high" || level === "caution") return "warning";
  return "info";
}

export default function BudgetPage() {
  const { userEmail, openPanel, setPendingPrompt, notify } = useApp();
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [period, setPeriod] = useState<"weekly" | "monthly">("monthly");
  const [amount, setAmount] = useState(2500);
  const [savingsTarget, setSavingsTarget] = useState(0);
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/budget");
      if (!res.ok) {
        setError("Could not load your budget insights right now.");
        return;
      }
      const d = (await res.json()) as BudgetSummary;
      setSummary(d);
      setPeriod(d.period);
      setAmount(d.budgetAmount);
      setSavingsTarget(d.savingsTarget);
      setCategoryBudgets(d.categoryBudgets ?? {});
    } catch {
      setError("Network error while loading budget insights.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (userEmail) load();
    else setLoading(false);
  }, [userEmail, load]);

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="wallet"
          title="Track your grocery budget"
          description="Sign in to set weekly or monthly budgets, see category spending trends, and get actionable savings insights."
          action={{ label: "Log in / Sign up", href: "/login?next=/budget" }}
        />
      </div>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanCats: Record<string, number> = {};
      for (const [k, v] of Object.entries(categoryBudgets)) {
        if (v > 0) cleanCats[k] = Math.round(v);
      }
      const res = await fetch("/api/budget", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ period, amount, savingsTarget, categoryBudgets: cleanCats }),
      });
      if (res.ok) {
        setSummary(await res.json());
        setEditing(false);
        notify("Budget updated", "success");
      } else {
        notify("Could not update budget", "error");
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-48 rounded-3xl" />
        <Skeleton className="h-56 rounded-3xl" />
        <Skeleton className="h-56 rounded-3xl" />
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="mx-auto max-w-4xl py-10 space-y-4">
        <Notice tone="danger">{error ?? "Budget data is unavailable."}</Notice>
        <Button size="sm" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  const pct = Math.min(100, Math.max(0, summary.percentUsed));
  const over = summary.remaining < 0;
  const maxDailyPaise = Math.max(1, ...summary.dailyTrend.map((d) => d.amountPaise));
  const chartPoints = summary.period === "weekly" ? summary.dailyTrend : summary.dailyTrend.slice(-14);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="brand" className="mb-2">Budget intelligence</Badge>
          <h1 className="text-page-title text-deep">My Budget</h1>
          <p className="text-supporting mt-0.5">
            {summary.periodBounds.label} · Calculated deterministically from your non-cancelled orders.
          </p>
        </div>
        <Button variant={editing ? "outline" : "primary"} size="sm" onClick={() => setEditing((v) => !v)}>
          {editing ? "Close editor" : summary.configured ? "Edit budget" : "Set budget"}
        </Button>
      </div>

      {!summary.configured && !editing && (
        <Notice tone="info">
          You haven&apos;t saved a custom budget yet — showing a default ₹2,500 monthly baseline. Tap <b>Set budget</b> to customize.
        </Notice>
      )}

      {editing && (
        <form onSubmit={save} className="space-y-5 rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap gap-2">
            {(["weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                aria-pressed={period === p}
                className={`min-h-10 rounded-full border px-5 text-[13px] font-bold capitalize transition ${
                  period === p ? "border-forest bg-mint text-deep" : "border-line bg-white text-ink"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Total ${period} budget (₹)`} htmlFor="b-amount">
              <Input
                id="b-amount"
                type="number"
                min={0}
                max={500000}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className="font-bold tabular-nums"
              />
            </Field>
            <Field label="Optional savings target (₹)" htmlFor="b-savings">
              <Input
                id="b-savings"
                type="number"
                min={0}
                max={amount}
                value={savingsTarget}
                onChange={(e) => setSavingsTarget(Number(e.target.value) || 0)}
                className="font-bold tabular-nums"
              />
            </Field>
          </div>

          <div className="space-y-2.5 border-t border-line pt-4">
            <p className="text-[13px] font-bold text-ink">Optional category budgets (₹)</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {CATEGORY_BUDGET_KEYS.map((cat) => (
                <label key={cat} className="block space-y-1">
                  <span className="block truncate text-[12px] font-semibold text-ink-muted">{cat}</span>
                  <Input
                    type="number"
                    min={0}
                    max={500000}
                    placeholder="No limit"
                    value={categoryBudgets[cat] ?? ""}
                    onChange={(e) =>
                      setCategoryBudgets((prev) => ({
                        ...prev,
                        [cat]: Number(e.target.value) || 0,
                      }))
                    }
                    className="h-10 text-[13px] font-bold tabular-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              Save budget
            </Button>
          </div>
        </form>
      )}

      {/* A. Budget Overview */}
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted capitalize">{summary.period} budget</p>
            <p className="mt-1 text-[1.9rem] font-extrabold tabular-nums text-deep">{rupees(summary.budgetAmount)}</p>
            <p className="text-[12px] text-ink-muted">
              Day {summary.periodBounds.daysElapsed} of {summary.periodBounds.daysTotal}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Committed spend</p>
            <p className="mt-1 text-[1.9rem] font-extrabold tabular-nums text-ink">{rupees(summary.committedSpending)}</p>
            <p className="text-[12px] text-ink-muted">
              {summary.orderCount} non-cancelled order{summary.orderCount === 1 ? "" : "s"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Completed vs. in progress</p>
            <p className="mt-1 text-[1.25rem] font-extrabold tabular-nums text-deep">{rupees(summary.completedSpending)}</p>
            <p className="text-[12px] text-ink-muted tabular-nums">
              In progress: {rupees(summary.inProgressSpending)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">{over ? "Over budget" : "Remaining"}</p>
            <p className={`mt-1 text-[1.9rem] font-extrabold tabular-nums ${over ? "text-danger" : "text-forest"}`}>
              {rupees(Math.abs(summary.remaining))}
            </p>
            <p className="text-[12px] text-ink-muted">{summary.percentUsed}% utilized</p>
          </div>
        </div>

        <div
          className="mt-5 h-3 w-full overflow-hidden rounded-full bg-surface-sunk"
          role="progressbar"
          aria-label="Budget utilization"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${over ? "bg-danger" : pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning-solid" : "bg-forest"}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
          <span>
            Unchecked-out cart items are not deducted.
            {summary.cancelledExcluded.count > 0 && (
              <> · {summary.cancelledExcluded.count} cancelled order{summary.cancelledExcluded.count === 1 ? "" : "s"} ({rupees(summary.cancelledExcluded.amount)}) excluded.</>
            )}
          </span>
          {summary.projection.remainingDailyAllowance != null && summary.periodBounds.daysRemaining > 0 && (
            <span className="font-semibold text-deep tabular-nums">
              Safe daily room: ~{rupees(summary.projection.remainingDailyAllowance)}/day
            </span>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="ai"
            size="sm"
            onClick={() => {
              const target = summary.remaining > 100 ? Math.min(summary.remaining, 500) : 300;
              setPendingPrompt(`I have ₹${Math.round(target)}. Suggest groceries for the next 3 days based on my goals.`);
              openPanel("chat");
            }}
          >
            <Icon name="sparkles" className="h-4 w-4" />
            Build a budget basket with AI
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPendingPrompt("How much have I spent this month and am I likely to exceed my budget?");
              openPanel("chat");
            }}
          >
            Ask AI about my spending
          </Button>
        </div>
      </section>

      {/* B. Structured Warnings */}
      {summary.warnings.length > 0 && (
        <section className="space-y-2" aria-label="Budget warnings and alerts">
          {summary.warnings.map((w) => (
            <Notice key={w.id} tone={warningTone(w.level)} className="text-[13px]">
              <span className="font-extrabold">{w.title}:</span> {w.message}
            </Notice>
          ))}
        </section>
      )}

      {/* C. Spending Trends & Projection */}
      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <section className="rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-card-title text-deep">Spending trend</h2>
              <p className="text-[12px] text-ink-muted">
                Daily committed spend ({summary.period === "weekly" ? "this week" : `last ${chartPoints.length} elapsed days`}).
              </p>
            </div>
            {summary.comparison.available && summary.comparison.deltaAmount != null && (
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                  summary.comparison.deltaAmount > 0 ? "bg-coral-50 text-coral-700" : "bg-mint text-deep"
                }`}
              >
                {summary.comparison.deltaAmount > 0 ? "+" : ""}
                {rupees(summary.comparison.deltaAmount)} vs. {summary.comparison.previousEquivalentLabel}
              </span>
            )}
          </div>

          {summary.orderCount === 0 ? (
            <p className="rounded-2xl bg-surface-sunk px-4 py-8 text-center text-[13px] text-ink-muted">
              No committed orders in {summary.periodBounds.label} yet.
            </p>
          ) : (
            <div className="flex h-40 items-end gap-1.5 sm:gap-2" role="img" aria-label="Daily committed spending bar chart">
              {chartPoints.map((pt) => {
                const heightPct = pt.amountPaise > 0 ? Math.max(8, Math.round((pt.amountPaise / maxDailyPaise) * 100)) : 3;
                return (
                  <div key={pt.dateKey} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5 min-w-0">
                    <div
                      title={`${pt.label}: ${rupees(pt.amount)} (${pt.orderCount} order${pt.orderCount === 1 ? "" : "s"})`}
                      className={`w-full max-w-10 rounded-t-lg transition-all ${pt.amountPaise > 0 ? "bg-forest" : "bg-surface-sunk"}`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="w-full truncate text-center text-[10px] font-semibold text-ink-muted">
                      {summary.period === "weekly" ? pt.label : pt.label.split(" ")[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <p className="mt-3 text-[12px] text-ink-muted">{summary.comparison.note}</p>
        </section>

        <section className="flex flex-col justify-between rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-card-title text-deep">Spending pace</h2>
              <Badge tone="neutral">Estimate</Badge>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Average per elapsed day</p>
              <p className="mt-0.5 text-[1.6rem] font-extrabold tabular-nums text-deep">
                {rupees(summary.projection.dailyAverage)}
                <span className="text-[13px] font-semibold text-ink-muted">/day</span>
              </p>
            </div>
            {summary.projection.available && summary.projection.projectedTotal != null ? (
              <div className="rounded-2xl bg-surface-sunk p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Projected {summary.period} total</p>
                <p className={`mt-0.5 text-[1.35rem] font-extrabold tabular-nums ${summary.projection.likelyToExceed ? "text-danger" : "text-forest"}`}>
                  {rupees(summary.projection.projectedTotal)}
                </p>
              </div>
            ) : (
              <p className="rounded-2xl bg-surface-sunk p-3.5 text-[12px] text-ink-secondary">
                {summary.projection.assumption}
              </p>
            )}
          </div>
          {summary.projection.available && (
            <p className="mt-3 text-[11px] leading-4 text-ink-muted">{summary.projection.assumption}</p>
          )}
        </section>
      </div>

      {/* D. Actionable Savings Suggestions */}
      {summary.savingsSuggestions.length > 0 && (
        <section className="space-y-3 rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div>
            <h2 className="text-card-title text-deep">Actionable savings ideas</h2>
            <p className="text-[12px] text-ink-muted">Grounded strictly in your purchase history and live store pricing.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {summary.savingsSuggestions.map((s) => (
              <div key={s.id} className="flex flex-col justify-between gap-2 rounded-2xl border border-line bg-canvas p-4">
                <div>
                  <p className="text-[13px] font-extrabold text-deep">{s.title}</p>
                  <p className="mt-1 text-[13px] leading-5 text-ink-secondary">{s.message}</p>
                </div>
                {s.alternative && (
                  <Link
                    href={`/p/${s.alternative.productId}`}
                    className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-mint px-2.5 py-1 text-[12px] font-bold text-deep hover:bg-brand-100"
                  >
                    View {s.alternative.name} ({rupees(s.alternative.price)}) →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* E. Category Breakdown & Recent Activity */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="mb-4">
            <h2 className="text-card-title text-deep">Category spending</h2>
            <p className="text-[12px] text-ink-muted">Item-level spend from non-cancelled orders (excludes delivery fees).</p>
          </div>
          {summary.categorySpend.length === 0 ? (
            <p className="text-[14px] text-ink-muted">Place an order to see real spending broken down by category.</p>
          ) : (
            <ul className="space-y-3.5">
              {summary.categorySpend.map((c) => {
                const catOver = c.budget ? c.amount > c.budget : false;
                return (
                  <li key={c.category} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[13px] font-bold">
                      <span className="truncate text-ink">
                        {c.category}
                        <span className="ml-1.5 text-[11px] font-semibold text-ink-muted">({c.itemCount} item{c.itemCount === 1 ? "" : "s"})</span>
                      </span>
                      <span className={`shrink-0 tabular-nums ${catOver ? "text-danger" : "text-ink-secondary"}`}>
                        {rupees(c.amount)}
                        {c.budget ? ` / ${rupees(c.budget)}` : ` (${c.sharePct}%)`}
                      </span>
                    </div>
                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full bg-surface-sunk"
                      role="progressbar"
                      aria-label={`${c.category} spending`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={c.budget ? Math.min(100, Math.round((c.amount / c.budget) * 100)) : c.sharePct}
                    >
                      <div
                        className={`h-full rounded-full ${catOver ? "bg-danger" : "bg-forest"}`}
                        style={{ width: `${c.budget ? Math.min(100, Math.round((c.amount / c.budget) * 100)) : c.sharePct}%` }}
                      />
                    </div>
                    {c.deltaAmount != null && c.deltaAmount !== 0 && (
                      <p className={`text-[11px] font-semibold ${c.isRising ? "text-coral-700" : "text-ink-muted"}`}>
                        {c.deltaAmount > 0 ? "+" : ""}
                        {rupees(c.deltaAmount)} vs. {summary.periodBounds.previousEquivalentLabel}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-card-title text-deep">Recent purchases</h2>
            <Link href="/orders" className="text-[12px] font-bold text-forest hover:underline">
              All orders ›
            </Link>
          </div>
          {summary.recentPurchases.length === 0 ? (
            <p className="text-[14px] text-ink-muted">No non-cancelled purchases tracked in this period yet.</p>
          ) : (
            <ul className="divide-y divide-line text-[14px]">
              {summary.recentPurchases.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">
                      {p.qty} × {p.name}
                    </p>
                    <p className="text-[12px] text-ink-muted">
                      {p.category} · {new Date(p.purchasedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                    </p>
                  </div>
                  <span className="shrink-0 font-extrabold tabular-nums text-deep">{rupees(p.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
