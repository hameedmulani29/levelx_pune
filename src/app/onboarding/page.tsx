"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, goalIconName } from "@/components/icons";
import { useApp } from "@/components/providers";
import { Badge, BrandMark, Button, Card, EmptyState, Field, Input, Notice, ProgressBar, Skeleton } from "@/components/ui";
import { DIET_OPTIONS, GOAL_BY_ID, GOAL_DEFINITIONS, SHOPPING_FREQUENCIES } from "@/lib/goals-config";
import { PRESET_LOCATIONS } from "@/lib/config";

const STEP_LABELS = ["Goals", "Preferences", "Budget", "Shopping", "Location", "Review"] as const;

const CATEGORY_CHOICES = [
  "Dairy, Bread & Eggs",
  "Fruits & Vegetables",
  "Atta, Rice & Dal",
  "Tea, Coffee & Breakfast",
  "Instant & Frozen Food",
  "Snacks & Munchies",
  "Cold Drinks & Juices",
  "Personal Care",
  "Cleaning & Household",
];

const SELECTED_CLASS = "border-forest bg-mint text-deep";
const UNSELECTED_CLASS = "border-line bg-surface text-ink hover:border-forest/35 hover:bg-surface-sunk/60";

export default function OnboardingPage() {
  const router = useRouter();
  const { userEmail, notify, location, setLocation } = useApp();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<{ id: number; label: string; line1: string; area: string; lat: number; lng: number }[]>([]);
  const [selectedGoals, setSelectedGoals] = useState<string[]>(["eat_healthier", "save_money"]);
  const [customGoal, setCustomGoal] = useState("");
  const [diet, setDiet] = useState<"none" | "veg" | "vegan" | "non_veg">("none");
  const [allergiesText, setAllergiesText] = useState("");
  const [includeBudget, setIncludeBudget] = useState(true);
  const [budgetPeriod, setBudgetPeriod] = useState<"weekly" | "monthly">("monthly");
  const [budgetAmount, setBudgetAmount] = useState(2500);
  const [savingsTarget, setSavingsTarget] = useState(0);
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "biweekly" | "monthly">("weekly");
  const [preferredCategories, setPreferredCategories] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!userEmail) return;
    Promise.all([fetch("/api/goals"), fetch("/api/budget"), fetch("/api/addresses")])
      .then(async ([gRes, bRes, aRes]) => {
        if (aRes.ok) {
          const aData = await aRes.json();
          if (Array.isArray(aData.addresses)) setSavedAddresses(aData.addresses);
        }
        if (gRes.ok) {
          const gData = await gRes.json();
          if (Array.isArray(gData.goals) && gData.goals.length > 0) {
            setSelectedGoals(gData.goals.map((g: { goalId: string }) => g.goalId));
            const custom = gData.goals.find((g: { goalId: string; customLabel?: string }) => g.goalId === "custom");
            if (custom?.customLabel) setCustomGoal(custom.customLabel);
          }
          if (gData.preferences) {
            setDiet(gData.preferences.diet ?? "none");
            setAllergiesText((gData.preferences.allergies ?? []).join(", "));
            setFrequency(gData.preferences.shoppingFrequency ?? "weekly");
            if (Array.isArray(gData.preferences.preferredCategories)) {
              setPreferredCategories(gData.preferences.preferredCategories);
            }
          }
        }
        if (bRes.ok) {
          const bData = await bRes.json();
          if (bData.configured) {
            setIncludeBudget(true);
            setBudgetPeriod(bData.period);
            setBudgetAmount(bData.budgetAmount);
            setSavingsTarget(bData.savingsTarget ?? 0);
          }
        }
      })
      .finally(() => setLoaded(true));
  }, [userEmail]);

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="target"
          title="Sign in to set your goals"
          description="Save your goals, optional preferences, and budget so Zuno can personalize your basket."
          action={{ label: "Log in / Sign up", href: "/login?mode=signup&next=/onboarding" }}
        />
      </div>
    );
  }

  function toggleGoal(id: string) {
    setSelectedGoals((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleCategory(cat: string) {
    setPreferredCategories((prev) => (prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]));
  }

  function nextFromStep1() {
    if (selectedGoals.length === 0) {
      setError("Pick at least one goal so Zuno knows what matters to you.");
      return;
    }
    setError(null);
    setStep(2);
  }

  async function chooseLocation(input: { lat: number; lng: number; label: string; addressId?: number }) {
    setLocBusy(true);
    setLocError(null);
    try {
      const { serviceable } = await setLocation(input);
      if (serviceable) {
        notify(`Delivering to ${input.label}`, "success");
      } else {
        setLocError("Sorry, we don't deliver to that area yet. Please choose one of the supported areas below.");
      }
    } catch (e) {
      setLocError((e as Error).message || "Could not resolve location. Please retry.");
    } finally {
      setLocBusy(false);
    }
  }

  function useCurrentGps() {
    if (!navigator.geolocation) {
      setLocError("Your browser cannot share location. Pick an area below.");
      return;
    }
    setLocBusy(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => chooseLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "Current location" }),
      () => {
        setLocBusy(false);
        setLocError("Location permission denied. Pick a supported area below.");
      },
      { timeout: 10000 },
    );
  }

  function nextFromStep3() {
    if (includeBudget && (budgetAmount < 100 || budgetAmount > 500_000 || Number.isNaN(budgetAmount))) {
      setError("Enter a valid budget between ₹100 and ₹5,00,000, or skip for now.");
      return;
    }
    setError(null);
    setStep(4);
  }

  async function finish() {
    if (selectedGoals.length === 0) {
      setError("Pick at least one goal to finish setup.");
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    const allergies = allergiesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const payload: Record<string, unknown> = {
        goals: selectedGoals.map((goalId) => ({
          goalId,
          customLabel: goalId === "custom" ? customGoal.trim() || "My custom routine" : null,
        })),
        preferences: {
          diet,
          allergies,
          preferredCategories,
          shoppingFrequency: frequency,
          onboardingCompleted: true,
        },
      };
      if (includeBudget && budgetAmount >= 100) {
        payload.budget = {
          period: budgetPeriod,
          amount: Math.min(500_000, Math.round(budgetAmount)),
          savingsTarget: Math.max(0, Math.min(Math.round(budgetAmount), Math.round(savingsTarget))),
        };
      }

      const res = await fetch("/api/goals", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save your preferences.");
        return;
      }
      notify("Your Zuno setup is ready!", "success");
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while saving your setup. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const progressPct = Math.round((step / 6) * 100);

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-2 sm:space-y-6 sm:py-4">
      <div className="flex flex-col space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <BrandMark size="sm" />
          <Badge tone="brand">
            Step {step} of 6 · {STEP_LABELS[step - 1]}
          </Badge>
        </div>
        <h1 className="text-page-title text-deep">
          {step === 1 && "What would you like Zuno to help you with?"}
          {step === 2 && "Let's understand your preferences."}
          {step === 3 && "What is your shopping budget?"}
          {step === 4 && "How do you usually shop?"}
          {step === 5 && "Where should we deliver?"}
          {step === 6 && "Your Zuno journey starts here."}
        </h1>
        <p className="max-w-2xl text-[14px] leading-6 text-ink-muted">
          {step === 1 && "Choose the goals that matter to you. You can update them anytime."}
          {step === 2 && "Optional and editable anytime. We never infer dietary restrictions or allergies."}
          {step === 3 && "Set a simple weekly or monthly limit in ₹, or skip this for now."}
          {step === 4 && "Optional — helps tailor quick picks and restock timing."}
          {step === 5 && "Choose a supported delivery area so Zuno can show live stock and real prices from your nearest store."}
          {step === 6 && "Review your setup below and jump into your personalized Zuno experience."}
        </p>
      </div>

      {/* Progress indicator */}
      <div className="space-y-2">
        <ProgressBar value={progressPct} label="Onboarding progress" size="sm" />
        <ol className="hidden items-center justify-between text-[10px] font-bold sm:flex">
          {STEP_LABELS.map((label, idx) => (
            <li key={label} className={idx + 1 === step ? "text-deep" : idx + 1 < step ? "text-forest" : "text-ink-subtle"}>
              {label}
            </li>
          ))}
        </ol>
      </div>

      {!loaded ? (
        <Skeleton className="h-72 rounded-panel" />
      ) : (
        <section className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-8">
          {/* Step 1 — Goals */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {GOAL_DEFINITIONS.map((g) => {
                  const active = selectedGoals.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGoal(g.id)}
                      aria-pressed={active}
                      className={`flex min-h-[108px] flex-col items-start rounded-2xl border p-4 text-left transition duration-[var(--duration-fast)] ${
                        active ? `${SELECTED_CLASS} ring-2 ring-lime/60` : UNSELECTED_CLASS
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                            active ? "bg-forest text-lime" : "bg-surface-sunk text-forest"
                          }`}
                        >
                          <Icon name={goalIconName(g.id)} className="h-5 w-5" />
                        </span>
                        {active && <Badge tone="lime">Selected</Badge>}
                      </div>
                      <span className="mt-2.5 text-[14px] font-bold text-ink">{g.label}</span>
                      <span className="mt-1 text-[12px] leading-4 text-ink-muted">{g.description}</span>
                    </button>
                  );
                })}
              </div>
              {selectedGoals.includes("custom") && (
                <Field label="Describe your custom goal" htmlFor="custom-goal">
                  <Input
                    id="custom-goal"
                    value={customGoal}
                    onChange={(e) => setCustomGoal(e.target.value)}
                    placeholder="e.g., Quick tiffin prep, hostel essentials"
                    maxLength={80}
                  />
                </Field>
              )}
            </div>
          )}

          {/* Step 2 — Preferences (optional) */}
          {step === 2 && (
            <div className="space-y-6">
              <fieldset>
                <legend className="mb-2.5 text-[14px] font-bold text-ink">Dietary preference (optional)</legend>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {DIET_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDiet(d.id)}
                      aria-pressed={diet === d.id}
                      className={`min-h-12 rounded-xl border px-3 text-[13px] font-bold transition duration-[var(--duration-fast)] ${
                        diet === d.id ? SELECTED_CLASS : UNSELECTED_CLASS
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <Field
                label="Allergies or food exclusions (optional)"
                htmlFor="allergies-input"
                hint="Sensitive info stored only on your account. You can edit or delete it anytime. Separate with commas."
              >
                <Input
                  id="allergies-input"
                  value={allergiesText}
                  onChange={(e) => setAllergiesText(e.target.value)}
                  placeholder="e.g., peanut, lactose, gluten"
                />
              </Field>
            </div>
          )}

          {/* Step 3 — Budget (optional) */}
          {step === 3 && (
            <div className="space-y-6">
              <fieldset>
                <legend className="mb-2.5 text-[14px] font-bold text-ink">Choose budget period</legend>
                <div className="flex flex-wrap gap-2.5">
                  {(["weekly", "monthly"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setIncludeBudget(true);
                        setBudgetPeriod(p);
                        setBudgetAmount(p === "weekly" ? 800 : 2500);
                      }}
                      aria-pressed={includeBudget && budgetPeriod === p}
                      className={`min-h-12 rounded-xl border px-5 text-[14px] font-bold capitalize transition duration-[var(--duration-fast)] ${
                        includeBudget && budgetPeriod === p ? SELECTED_CLASS : UNSELECTED_CLASS
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIncludeBudget(false);
                      setError(null);
                      setStep(4);
                    }}
                    className="min-h-12 rounded-xl border border-line bg-surface-sunk px-4 text-[13px] font-semibold text-ink-secondary transition hover:border-forest/35"
                  >
                    Skip for now
                  </button>
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Total ${budgetPeriod} budget (₹)`} htmlFor="budget-amount">
                  <Input
                    id="budget-amount"
                    type="number"
                    min={100}
                    max={500000}
                    value={budgetAmount}
                    onChange={(e) => {
                      setIncludeBudget(true);
                      setBudgetAmount(Number(e.target.value));
                    }}
                    className="font-bold tabular-nums"
                  />
                </Field>
                <Field label="Optional savings target (₹)" htmlFor="savings-target">
                  <Input
                    id="savings-target"
                    type="number"
                    min={0}
                    max={budgetAmount}
                    value={savingsTarget}
                    onChange={(e) => setSavingsTarget(Number(e.target.value) || 0)}
                    className="font-bold tabular-nums"
                  />
                </Field>
              </div>

              <div className="flex flex-wrap gap-2">
                {(budgetPeriod === "weekly" ? [500, 800, 1200, 2000] : [1500, 2500, 4000, 6000]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setIncludeBudget(true);
                      setBudgetAmount(preset);
                    }}
                    className={`min-h-10 rounded-xl border px-3.5 text-[12px] font-bold transition duration-[var(--duration-fast)] ${
                      includeBudget && budgetAmount === preset
                        ? "border-forest bg-lime text-deep"
                        : "border-line bg-surface-sunk text-ink hover:border-forest/35"
                    }`}
                  >
                    ₹{preset.toLocaleString("en-IN")}
                  </button>
                ))}
              </div>
              <p className="text-[12px] text-ink-subtle">
                Planning limit only — Zuno does not create a wallet or link any bank account.
              </p>
            </div>
          )}

          {/* Step 4 — Shopping preferences (optional) */}
          {step === 4 && (
            <div className="space-y-6">
              <fieldset>
                <legend className="mb-2.5 text-[14px] font-bold text-ink">How often do you usually shop?</legend>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {SHOPPING_FREQUENCIES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFrequency(f.id)}
                      aria-pressed={frequency === f.id}
                      className={`min-h-12 rounded-xl border px-3 text-[13px] font-bold transition duration-[var(--duration-fast)] ${
                        frequency === f.id ? SELECTED_CLASS : UNSELECTED_CLASS
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-2.5 text-[14px] font-bold text-ink">Preferred categories (optional)</legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_CHOICES.map((cat) => {
                    const active = preferredCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        aria-pressed={active}
                        className={`min-h-10 rounded-lg border px-3.5 text-[12px] font-bold transition duration-[var(--duration-fast)] ${
                          active
                            ? "border-forest bg-mint text-deep"
                            : "border-line bg-surface text-ink-secondary hover:border-forest/35"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}

          {/* Step 5 — Delivery Location */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-sunk p-4">
                <div>
                  <p className="text-eyebrow text-ink-muted">Selected location</p>
                  {location?.storeId ? (
                    <p className="mt-1 flex items-center gap-1.5 text-[15px] font-bold text-deep">
                      <Icon name="check-circle" className="h-4 w-4 text-forest" />
                      {location.label}
                      {location.etaMinutes ? (
                        <span className="ml-1 text-[12px] font-semibold text-forest">· ~{location.etaMinutes} min delivery</span>
                      ) : null}
                    </p>
                  ) : (
                    <p className="mt-1 text-[14px] font-medium text-ink-secondary">No location selected yet</p>
                  )}
                </div>
                <Button variant="outline" size="sm" loading={locBusy} onClick={useCurrentGps}>
                  {!locBusy && <Icon name="map-pin" className="h-4 w-4" />}
                  Use current location
                </Button>
              </div>

              {locError && <Notice tone="danger">{locError}</Notice>}

              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-label text-ink">Saved addresses</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {savedAddresses.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        disabled={locBusy}
                        onClick={() => chooseLocation({ lat: a.lat, lng: a.lng, label: `${a.label} - ${a.line1}`, addressId: a.id })}
                        className={`rounded-2xl border p-3.5 text-left transition duration-[var(--duration-fast)] ${
                          location?.addressId === a.id ? "border-forest bg-mint" : "border-line bg-surface hover:border-forest/35"
                        }`}
                      >
                        <p className="text-[14px] font-bold text-ink">{a.label}</p>
                        <p className="mt-0.5 text-[12px] text-ink-muted">
                          {a.line1}
                          {a.area ? `, ${a.area}` : ""}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-label text-ink">Supported areas (Hyderabad)</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {PRESET_LOCATIONS.map((p) => {
                    const selected = location?.label === p.label && Boolean(location?.storeId);
                    return (
                      <button
                        key={p.label}
                        type="button"
                        disabled={locBusy}
                        aria-pressed={selected}
                        onClick={() => chooseLocation({ ...p })}
                        className={`min-h-12 rounded-xl border px-3.5 text-left text-[13px] font-bold transition duration-[var(--duration-fast)] ${
                          selected ? `${SELECTED_CLASS} ring-2 ring-lime/60` : UNSELECTED_CLASS
                        }`}
                      >
                        {selected ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Icon name="check" className="h-3.5 w-3.5" />
                            {p.label}
                          </span>
                        ) : (
                          p.label
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Step 6 — Personalized Welcome Summary */}
          {step === 6 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-brand-200 bg-mint p-5">
                <p className="text-eyebrow text-forest">Your goals</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {selectedGoals.map((id) => {
                    const def = GOAL_BY_ID.get(id);
                    const label = id === "custom" ? customGoal.trim() || "Custom goal" : def?.label ?? id;
                    return (
                      <Badge key={id} tone="lime" className="gap-1.5 px-3 py-1 text-[12px]">
                        <Icon name={goalIconName(id)} className="h-3.5 w-3.5" />
                        {label}
                      </Badge>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Card variant="soft">
                  <p className="text-eyebrow text-ink-muted">Preferences</p>
                  <p className="mt-1 text-[14px] font-bold capitalize text-ink">
                    Diet: {diet === "none" ? "No preference" : diet.replace("_", "-")}
                  </p>
                  <p className="mt-0.5 text-[13px] text-ink-muted">
                    Exclusions: {allergiesText.trim() || "None specified"}
                  </p>
                  <p className="mt-0.5 text-[13px] capitalize text-ink-muted">Frequency: {frequency}</p>
                </Card>

                <Card variant="soft">
                  <p className="text-eyebrow text-ink-muted">Budget</p>
                  {includeBudget ? (
                    <>
                      <p className="mt-1 text-[18px] font-extrabold tabular-nums text-deep">
                        ₹{Math.round(budgetAmount).toLocaleString("en-IN")}{" "}
                        <span className="text-[12px] font-semibold capitalize text-ink-muted">/ {budgetPeriod}</span>
                      </p>
                      {savingsTarget > 0 && (
                        <p className="mt-0.5 text-[12px] text-ink-muted">
                          Savings goal: ₹{Math.round(savingsTarget).toLocaleString("en-IN")}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-1 text-[14px] font-semibold text-ink-muted">Skipped for now (set anytime in Budget)</p>
                  )}
                </Card>

                <Card variant="soft" className="sm:col-span-2">
                  <p className="text-eyebrow text-ink-muted">Delivery location</p>
                  <p className="mt-1 text-[14px] font-bold text-ink">
                    {location?.storeId ? (
                      <>
                        {location.label}
                        {location.etaMinutes ? ` · ~${location.etaMinutes} min delivery` : ""}
                      </>
                    ) : (
                      "Not selected yet (you can choose one on the homepage)"
                    )}
                  </p>
                </Card>

                <div className="rounded-2xl border border-brand-200 bg-mint/60 p-4 text-[13px] leading-5 text-ink-secondary sm:col-span-2">
                  <b className="text-deep">How Zuno adapts to you:</b> Recommendations use your selected goals, preferred
                  categories, and budget. Budget insights and smart restock estimates update automatically as you
                  complete orders, and you can manage everything anytime in <b>Profile &amp; Settings</b>.
                </div>
              </div>
            </div>
          )}

          {error && (
            <Notice tone="danger" className="mt-4 text-[13px]">
              {error}
            </Notice>
          )}

          {/* Footer controls */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            {step > 1 ? (
              <Button variant="outline" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5 | 6)}>
                <Icon name="chevron-left" className="h-4 w-4" />
                Back
              </Button>
            ) : (
              <span className="hidden sm:block" />
            )}

            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              {(step === 2 || step === 3 || step === 4) && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (step === 3) setIncludeBudget(false);
                    setError(null);
                    setStep(5);
                  }}
                >
                  Skip optional steps
                </Button>
              )}
              {(step === 2 || step === 4 || step === 5) && (
                <Button variant="ghost" onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5 | 6)}>
                  Skip
                </Button>
              )}

              {step === 1 && (
                <Button onClick={nextFromStep1}>
                  Continue <Icon name="arrow-right" className="h-4 w-4" />
                </Button>
              )}
              {step === 2 && (
                <Button onClick={() => setStep(3)}>
                  Continue <Icon name="arrow-right" className="h-4 w-4" />
                </Button>
              )}
              {step === 3 && (
                <Button onClick={nextFromStep3}>
                  Continue <Icon name="arrow-right" className="h-4 w-4" />
                </Button>
              )}
              {step === 4 && (
                <Button onClick={() => setStep(5)}>
                  Continue <Icon name="arrow-right" className="h-4 w-4" />
                </Button>
              )}
              {step === 5 && (
                <Button onClick={() => setStep(6)} disabled={locBusy}>
                  Review setup <Icon name="arrow-right" className="h-4 w-4" />
                </Button>
              )}
              {step === 6 && (
                <Button onClick={finish} loading={saving} size="lg">
                  {saving ? "Saving…" : "Explore My Zuno"}
                </Button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
