import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { GOAL_DEFINITIONS } from "@/lib/goals-config";
import { Icon, categoryIconName, goalIconName, type IconName } from "./icons";
import { Badge, BrandMark, Card } from "./ui";

const HERO_BASKET = [
  { name: "Toned Milk · 1 L", note: "Goal match · Build muscle", price: "₹56", category: "Dairy" },
  { name: "Farm Eggs · 12 pcs", note: "Everyday staple · Protein", price: "₹104", category: "Dairy, Bread & Eggs" },
  { name: "Rolled Oats · 500 g", note: "Restock reminder in 3 days", price: "₹115", category: "Breakfast" },
];

const RECOMMENDATION_PREVIEW = [
  { name: "Greek Yogurt · 400 g", reason: "High protein · fits your budget", price: "₹95", goal: "Build muscle", category: "Dairy" },
  { name: "Whole Wheat Atta · 5 kg", reason: "Value pack · save money", price: "₹285", goal: "Save money", category: "Atta & flours" },
  { name: "Mixed Vegetables · 500 g", reason: "Fresh produce for your goals", price: "₹62", goal: "Eat healthier", category: "Vegetables" },
];

const RESTOCK_PREVIEW = [
  { name: "Toned Milk · 1 L", last: "Bought 5 days ago", estimate: "Might be running low", confidence: "From past orders", urgent: true, category: "Milk" },
  { name: "Rolled Oats · 500 g", last: "Bought 11 days ago", estimate: "Est. restock in ~3 days", confidence: "From past orders", urgent: false, category: "Breakfast" },
  { name: "Dishwash Gel · 750 ml", last: "Bought once", estimate: "Still learning your cycle", confidence: "Learning", urgent: false, category: "Cleaning" },
];

const STEPS: { n: string; title: string; desc: string; icon: IconName }[] = [
  { n: "01", title: "Tell Zuno your goals", desc: "Pick what matters now — from student savings to healthier breakfasts.", icon: "target" },
  { n: "02", title: "Set your budget", desc: "Choose a weekly or monthly limit in ₹ so recommendations stay realistic.", icon: "wallet" },
  { n: "03", title: "Get personalized picks", desc: "See real in-stock items from your nearest store matched to your goals.", icon: "sparkles" },
  { n: "04", title: "Shop and restock on time", desc: "Place orders, track spending, and get gentle reminders before essentials run low.", icon: "refresh" },
];

const TRUST_POINTS = [
  { title: "Verified store catalog", desc: "Every price and stock level comes from your nearest store. Zuno never invents products or discounts." },
  { title: "Deterministic budget math", desc: "Spending summaries are calculated from your real orders, not estimates from a black box." },
  { title: "Your data stays yours", desc: "Diet and allergy preferences are optional, stored only on your account, and editable anytime." },
  { title: "In-app updates only", desc: "Notifications appear inside Zuno only. No push messages, email or SMS are sent." },
];

export function LandingPage() {
  const goals = GOAL_DEFINITIONS.filter((g) => g.id !== "custom");

  return (
    <div className="pb-4">
      {/* Navigation */}
      <nav
        aria-label="Landing page sections"
        className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur-sm"
      >
        <Link href="/" className="inline-flex items-center" aria-label={`${APP_NAME} home`}>
          <BrandMark size="sm" />
        </Link>
        <div className="hidden items-center gap-1 text-[13px] font-semibold text-ink-secondary md:flex">
          <a href="#goals" className="rounded-lg px-3 py-1.5 transition hover:bg-surface-sunk hover:text-ink">
            Goals
          </a>
          <a href="#budget" className="rounded-lg px-3 py-1.5 transition hover:bg-surface-sunk hover:text-ink">
            Budget
          </a>
          <a href="#assistant" className="rounded-lg px-3 py-1.5 transition hover:bg-surface-sunk hover:text-ink">
            AI Assistant
          </a>
          <a href="#restock" className="rounded-lg px-3 py-1.5 transition hover:bg-surface-sunk hover:text-ink">
            Restock
          </a>
          <a href="#how-it-works" className="rounded-lg px-3 py-1.5 transition hover:bg-surface-sunk hover:text-ink">
            How it works
          </a>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-xl px-3 text-[13px] font-bold text-ink-secondary transition hover:bg-surface-sunk hover:text-ink"
          >
            Login
          </Link>
          <Link
            href="/login?mode=signup"
            className="inline-flex h-10 items-center rounded-xl bg-forest px-4 text-[13px] font-bold text-white transition duration-150 hover:bg-deep active:scale-[0.98]"
          >
            Get Started
          </Link>
        </div>
      </nav>

      <div className="space-y-20 pt-10 sm:space-y-28 sm:pt-14">
        {/* Hero */}
        <section id="top" className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-6">
            <Badge tone="brand" className="px-3 py-1 text-[12px]">
              Goal-based AI shopping companion
            </Badge>
            <h1 className="text-[2.5rem] font-extrabold leading-[1.05] tracking-tight text-deep sm:text-[3.4rem]">
              Shop Smarter.
              <br />
              Live Better.
            </h1>
            <p className="max-w-xl text-[16px] leading-7 text-ink-muted sm:text-[17px]">
              {APP_NAME} turns your lifestyle goals and budget into a personal shopping plan. Discover relevant products,
              spend with intention, and get honest reminders before everyday essentials run low.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/login?mode=signup"
                className="inline-flex h-[50px] items-center justify-center gap-2 rounded-xl bg-forest px-7 text-[15px] font-bold text-white shadow-xs transition duration-150 hover:bg-deep active:scale-[0.98]"
              >
                Get Started
                <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-[50px] items-center justify-center rounded-xl border border-line-strong bg-white px-6 text-[15px] font-bold text-ink transition duration-150 hover:border-forest hover:bg-mint/50"
              >
                Login
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-[13px] font-semibold text-ink-secondary">
              {["Goal-first recommendations", "Deterministic ₹ budget tracking", "Verified store catalog only"].map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Icon name="check" className="h-3.5 w-3.5 text-forest" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Smart plan preview */}
          <div className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card-hover)] sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Illustrative preview</p>
                <p className="text-card-title text-deep">Your Zuno plan for the week</p>
              </div>
              <Badge tone="brand" className="shrink-0 whitespace-nowrap">Weekly ₹800</Badge>
            </div>

            <div className="mb-4 flex flex-wrap gap-1.5">
              {["build_muscle", "save_money"].map((id) => (
                <span
                  key={id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-mint px-2.5 py-1 text-[12px] font-bold text-deep"
                >
                  <Icon name={goalIconName(id)} className="h-3.5 w-3.5" />
                  {GOAL_DEFINITIONS.find((g) => g.id === id)?.label}
                </span>
              ))}
            </div>

            <ul className="space-y-2">
              {HERO_BASKET.map((item) => (
                <li key={item.name} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas/70 p-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-forest">
                      <Icon name={categoryIconName(item.category)} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-ink">{item.name}</p>
                      <p className="truncate text-[11px] text-ink-muted">{item.note}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-deep">{item.price}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-xl border border-line bg-white p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-ink-secondary">Weekly budget used</span>
                <span className="font-extrabold tabular-nums text-deep">₹275 of ₹800</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-sunk" aria-hidden>
                <div className="h-full w-[34%] rounded-full bg-forest" />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-lavender-200 bg-lavender-50 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-[12px] font-bold text-lavender-700">
                <Icon name="sparkles" className="h-4 w-4" />
                AI Assistant
              </span>
              <span className="truncate text-[11px] text-ink-secondary">“Plan 3 days of meals under ₹500”</span>
            </div>
          </div>
        </section>

        {/* Goal selection preview */}
        <section id="goals" className="scroll-mt-20 space-y-6">
          <div className="max-w-2xl space-y-2">
            <Badge tone="brand">Goal-based shopping</Badge>
            <h2 className="text-page-title text-deep">Your goals shape every recommendation.</h2>
            <p className="text-[15px] leading-6 text-ink-muted">
              Tell {APP_NAME} what you are working toward. Your homepage, product picks and budget tips adapt around
              those priorities — not generic categories.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {goals.map((g, idx) => {
              const selected = idx < 2;
              return (
                <Card
                  key={g.id}
                  className={`transition duration-150 hover:-translate-y-0.5 ${
                    selected ? "border-forest/35 bg-mint/50" : "hover:border-forest/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        selected ? "bg-forest text-lime" : "bg-surface-sunk text-forest"
                      }`}
                    >
                      <Icon name={goalIconName(g.id)} className="h-5 w-5" />
                    </span>
                    {selected && <Badge tone="lime">Selected</Badge>}
                  </div>
                  <h3 className="mt-3 text-[15px] font-bold text-ink">{g.label}</h3>
                  <p className="mt-1 text-[13px] leading-5 text-ink-muted">{g.description}</p>
                </Card>
              );
            })}
          </div>
          <p className="text-[12px] font-medium text-ink-subtle">
            Illustrative goal preview. You pick your own goals during onboarding.
          </p>
        </section>

        {/* Product recommendation preview */}
        <section id="picks" className="grid items-center gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <Badge tone="brand">Personalized recommendations</Badge>
            <h2 className="text-page-title text-deep">Products that fit your goals, not random upsells.</h2>
            <p className="text-[15px] leading-6 text-ink-muted">
              {APP_NAME} ranks real in-stock items against your selected goals, optional diet preferences and remaining
              budget. Every product card shows why it was picked — and you can hide anything that misses the mark.
            </p>
            <ul className="space-y-2.5 text-[14px] font-medium text-ink-secondary">
              {[
                "Clear goal labels and short, grounded reasons",
                "Feedback that teaches Zuno what to show less",
                "Affordable alternatives from the same store",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Icon name="check-circle" className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Illustrative preview</p>
              <Badge tone="brand">Matched to goals</Badge>
            </div>
            <ul className="space-y-2.5">
              {RECOMMENDATION_PREVIEW.map((item) => (
                <li key={item.name} className="rounded-xl border border-line bg-canvas/60 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-forest">
                        <Icon name={categoryIconName(item.category)} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-ink">{item.name}</p>
                        <p className="truncate text-[12px] text-ink-muted">{item.reason}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[14px] font-extrabold tabular-nums text-deep">{item.price}</span>
                  </div>
                  <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-brand-200 bg-mint px-2 py-0.5 text-[11px] font-bold text-deep">
                    <Icon name="target" className="h-3 w-3" />
                    {item.goal}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Budget intelligence */}
        <section id="budget" className="grid scroll-mt-20 items-center gap-8 lg:grid-cols-2">
          <div className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:order-1">
            <div className="mb-4 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Illustrative budget view</p>
              <Badge tone="neutral">Monthly plan</Badge>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Budget", value: "₹2,500", tone: "" },
                { label: "Spent", value: "₹1,450", tone: "" },
                { label: "Left", value: "₹1,050", tone: "bg-mint border border-brand-200" },
              ].map((s) => (
                <div key={s.label} className={`rounded-xl bg-surface-sunk p-3 ${s.tone}`}>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">{s.label}</p>
                  <p className="mt-1 text-[18px] font-extrabold tabular-nums text-deep">{s.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-surface-sunk" aria-hidden>
              <div className="h-full w-[58%] rounded-full bg-forest" />
            </div>
            <p className="mt-2.5 text-[12px] text-ink-muted">58% used · Calculated from your completed orders.</p>
            <div className="mt-4 space-y-2.5">
              {[
                { label: "Dairy, Bread & Eggs", pct: 32 },
                { label: "Fruits & Vegetables", pct: 18 },
                { label: "Snacks & Munchies", pct: 14 },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex items-center justify-between text-[12px] font-semibold text-ink-secondary">
                    <span>{row.label}</span>
                    <span className="tabular-nums">{row.pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunk" aria-hidden>
                    <div className="h-full rounded-full bg-forest/70" style={{ width: `${row.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:order-2">
            <Badge tone="brand">Budget intelligence</Badge>
            <h2 className="text-page-title text-deep">Make every rupee count.</h2>
            <p className="text-[15px] leading-6 text-ink-muted">
              Set a simple weekly or monthly grocery limit — no wallet, no bank link, no guesswork.
            </p>
            <ul className="space-y-3 text-[14px] font-medium text-ink-secondary">
              {[
                { icon: "chart" as IconName, text: "See total spent, remaining budget and category breakdown." },
                { icon: "tag" as IconName, text: "Spot affordable alternatives before you check out." },
                { icon: "trending-up" as IconName, text: "Plan weekly baskets around what is left in your budget." },
              ].map((item) => (
                <li key={item.text} className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-sunk text-forest">
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                  <span className="pt-1.5">{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* AI shopping assistant */}
        <section id="assistant" className="grid scroll-mt-20 items-center gap-8 rounded-panel border border-lavender-200 bg-lavender-50 p-6 sm:p-10 lg:grid-cols-2">
          <div className="space-y-4">
            <Badge tone="ai">
              <Icon name="sparkles" className="h-3 w-3" />
              AI Shopping Assistant
            </Badge>
            <h2 className="text-page-title text-deep">Ask naturally. Shop from verified stock.</h2>
            <p className="text-[15px] leading-6 text-ink-secondary">
              {APP_NAME} checks your goals, optional diet preferences, remaining budget and live store catalog before
              suggesting products. Nothing gets added to your basket without your confirmation.
            </p>
            <p className="text-[12px] font-semibold text-lavender-700">
              The conversation shown here is an illustrative example, not a live AI response.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-lavender-200 bg-white p-5 shadow-[var(--shadow-card)]">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-lavender px-4 py-2.5 text-[14px] font-semibold text-ink">
                I have ₹500. Help me plan groceries for three days.
              </p>
            </div>
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-lavender-700">
                <Icon name="sparkles" className="h-3.5 w-3.5" />
                Preview · Goal and budget filter
              </span>
              <p className="rounded-2xl rounded-tl-sm border border-line bg-surface-sunk px-4 py-2.5 text-[14px] text-ink">
                Here is an example 3-day starter list under ₹500. Sign in to search live prices from your nearest store:
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { name: "Toned Milk 1 L", tag: "Breakfast", category: "Milk" },
                  { name: "Brown Bread", tag: "Quick meal", category: "Bread" },
                  { name: "Farm Eggs 6 pcs", tag: "Protein", category: "Eggs" },
                  { name: "Bananas", tag: "Easy snack", category: "Fruits" },
                ].map((p) => (
                  <div key={p.name} className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lavender-50 text-lavender-700">
                      <Icon name={categoryIconName(p.category)} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-ink">{p.name}</p>
                      <p className="text-[11px] text-ink-muted">{p.tag}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Smart restock */}
        <section id="restock" className="grid scroll-mt-20 items-center gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <Badge tone="brand">Smart restock</Badge>
            <h2 className="text-page-title text-deep">Know when essentials might run low.</h2>
            <p className="text-[15px] leading-6 text-ink-muted">
              {APP_NAME} learns from your completed orders and typical purchase cycles. When an item is likely due, it
              shows a gentle reminder with an honest confidence level — never a guaranteed consumption date.
            </p>
            <ul className="space-y-2.5 text-[14px] font-medium text-ink-secondary">
              {[
                "One-click reorder at today's verified price",
                "Useful for repeat buys, honest when history is thin",
                "Snooze, dismiss or set your own cycle anytime",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Icon name="check-circle" className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Illustrative restock view</p>
              <Badge tone="neutral">Estimates</Badge>
            </div>
            <ul className="space-y-2.5">
              {RESTOCK_PREVIEW.map((item) => (
                <li
                  key={item.name}
                  className={`rounded-xl border p-3.5 ${item.urgent ? "border-brand-200 bg-mint/50" : "border-line bg-canvas/60"}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-forest">
                        <Icon name={categoryIconName(item.category)} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-ink">{item.name}</p>
                        <p className="truncate text-[12px] text-ink-muted">{item.last}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-bold text-forest">
                      {item.confidence}
                    </span>
                  </div>
                  <p className={`mt-2 text-[12px] font-semibold ${item.urgent ? "text-deep" : "text-ink-secondary"}`}>
                    {item.estimate}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-ink-subtle">
              Estimates from repeat purchases only. New items stay in a learning state.
            </p>
          </div>
        </section>

        {/* How Zuno works */}
        <section id="how-it-works" className="scroll-mt-20 space-y-6">
          <div className="max-w-xl space-y-2">
            <Badge tone="brand">How it works</Badge>
            <h2 className="text-page-title text-deep">Four simple steps to calmer shopping.</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-mint text-forest">
                    <Icon name={s.icon} className="h-4 w-4" />
                  </span>
                  <span className="text-[12px] font-extrabold tracking-wider text-ink-subtle">{s.n}</span>
                </div>
                <h3 className="mt-3 text-[15px] font-bold text-ink">{s.title}</h3>
                <p className="mt-1 text-[13px] leading-5 text-ink-muted">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Trust and privacy */}
        <section className="space-y-6">
          <div className="max-w-xl space-y-2">
            <Badge tone="brand">
              <Icon name="shield" className="h-3 w-3" />
              Trust and privacy
            </Badge>
            <h2 className="text-page-title text-deep">Built on real data and clear limits.</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST_POINTS.map((t) => (
              <div key={t.title} className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="text-[14px] font-bold text-ink">{t.title}</h3>
                <p className="mt-1.5 text-[13px] leading-5 text-ink-muted">{t.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="rounded-panel bg-deep px-6 py-12 text-center text-white sm:px-10 sm:py-14">
          <div className="mx-auto max-w-xl space-y-4">
            <h2 className="text-page-title">Ready to shop with a plan?</h2>
            <p className="text-[15px] leading-6 text-white/85">Start with your goals. Let {APP_NAME} help with the rest.</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login?mode=signup"
                className="inline-flex h-[50px] items-center justify-center rounded-xl bg-lime px-8 text-[15px] font-extrabold text-deep transition duration-150 hover:bg-lime-hover active:scale-[0.98]"
              >
                Get Started
              </Link>
              <Link
                href="/login"
                className="inline-flex h-[50px] items-center justify-center rounded-xl border border-white/25 px-6 text-[15px] font-bold text-white transition duration-150 hover:bg-white/10"
              >
                Login
              </Link>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-line pt-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <BrandMark size="sm" />
              <p className="max-w-xs text-[13px] leading-5 text-ink-muted">
                {APP_TAGLINE} Your goal-based AI shopping companion for everyday essentials.
              </p>
            </div>
            <div>
              <h3 className="mb-3 text-[13px] font-bold text-ink">Product</h3>
              <ul className="space-y-2 text-[13px] text-ink-muted">
                <li>
                  <a href="#goals" className="transition hover:text-forest">
                    Goals
                  </a>
                </li>
                <li>
                  <a href="#budget" className="transition hover:text-forest">
                    Budget intelligence
                  </a>
                </li>
                <li>
                  <a href="#assistant" className="transition hover:text-forest">
                    AI Assistant
                  </a>
                </li>
                <li>
                  <a href="#restock" className="transition hover:text-forest">
                    Smart restock
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="mb-3 text-[13px] font-bold text-ink">Account</h3>
              <ul className="space-y-2 text-[13px] text-ink-muted">
                <li>
                  <Link href="/login?mode=signup" className="transition hover:text-forest">
                    Create account
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="transition hover:text-forest">
                    Login
                  </Link>
                </li>
                <li>
                  <Link href="/onboarding" className="transition hover:text-forest">
                    Goals and preferences
                  </Link>
                </li>
                <li>
                  <Link href="/budget" className="transition hover:text-forest">
                    My Budget
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="mb-3 text-[13px] font-bold text-ink">About this demo</h3>
              <p className="text-[13px] leading-5 text-ink-muted">
                Stores, prices, riders and payments are simulated for demonstration. No real payment is charged.
                Privacy and terms are pending production legal review.
              </p>
            </div>
          </div>
          <div className="mt-8 border-t border-line pt-5 text-[12px] text-ink-subtle">
            © {new Date().getFullYear()} {APP_NAME}. {APP_TAGLINE}
          </div>
        </footer>
      </div>
    </div>
  );
}
