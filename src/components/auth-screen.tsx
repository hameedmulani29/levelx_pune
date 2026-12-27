"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { sanitizeInternalNextPath } from "@/lib/security";
import { Icon } from "./icons";
import { useApp } from "./providers";
import { BrandMark, Button, Field, Input, Notice, buttonClassName } from "./ui";
import { PasswordInput, Tabs } from "./ui-client";

const VALUE_POINTS = [
  "Goal-first recommendations from live store stock",
  "Deterministic budget tracking from real orders",
  "Smart restock reminders with honest confidence",
];

export function AuthScreen({ initialMode = "login" }: { initialMode?: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const { userEmail } = useApp();
  const modeParam = params.get("mode");
  const next = sanitizeInternalNextPath(params.get("next"), "/");

  const [mode, setMode] = useState<"login" | "signup">(
    modeParam === "signup" ? "signup" : initialMode,
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (modeParam === "signup") setMode("signup");
    else if (modeParam === "login") setMode("login");
  }, [modeParam]);

  useEffect(() => {
    if (userEmail) router.replace(next);
  }, [userEmail, next, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (mode === "signup") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload = mode === "signup" ? { email, password, name: name.trim() || undefined } : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Authentication failed. Please try again.");
        return;
      }
      if (data.needsOnboarding) {
        router.replace("/onboarding");
      } else {
        router.replace(next);
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto my-4 grid max-w-5xl overflow-hidden rounded-panel border border-line bg-surface shadow-[var(--shadow-card)] sm:my-8 lg:grid-cols-[1.02fr_0.98fr]">
      {/* Brand panel (desktop) */}
      <aside className="hidden flex-col justify-between bg-forest p-8 text-white lg:flex xl:p-10">
        <Link href="/welcome" aria-label="Explore Zuno landing page" className="inline-flex w-fit">
          <span className="rounded-xl bg-white px-3 py-2">
            <BrandMark size="md" />
          </span>
        </Link>
        <div className="space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
            <Icon name="sparkles" className="h-3.5 w-3.5" />
            Goal-based AI shopping companion
          </span>
          <h2 className="text-[2rem] font-extrabold leading-[1.12] tracking-tight">
            Shop Smarter.
            <br />
            Live Better.
          </h2>
          <ul className="space-y-2.5 text-[14px] font-medium text-white/90">
            {VALUE_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <Icon name="check-circle" className="mt-0.5 h-4 w-4 shrink-0 text-lime" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[12px] leading-5 text-white/70">
          Demo environment: stores, riders and payments are simulated. No real payment is charged.
        </p>
      </aside>

      {/* Form panel */}
      <section className="p-5 sm:p-8 xl:p-10">
        <div className="mb-6 flex flex-col items-center text-center lg:items-start lg:text-left">
          <Link href="/welcome" aria-label="Explore Zuno landing page" className="mb-4 lg:hidden">
            <BrandMark size="md" />
          </Link>
          <h1 className="text-section-title text-deep">
            {mode === "signup" ? "Create your Zuno account." : "Welcome back."}
          </h1>
          <p className="text-supporting mt-1.5 text-[14px]">
            {mode === "signup"
              ? "Your smarter shopping journey starts here."
              : "Pick up where your smarter shopping journey left off."}
          </p>
        </div>

        <Tabs
          tabs={[
            { id: "login", label: "Log in" },
            { id: "signup", label: "Sign up" },
          ]}
          value={mode}
          onChange={(id) => {
            setMode(id);
            setError(null);
          }}
          label="Choose login or registration"
          className="mb-5"
        />

        <form onSubmit={submit} className="space-y-4" noValidate>
          {mode === "signup" && (
            <Field label="Name" htmlFor="auth-name" hint="Optional — used for your personalized greeting">
              <Input
                id="auth-name"
                type="text"
                autoComplete="given-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Aarav"
              />
            </Field>
          )}

          <Field label="Email address" htmlFor="auth-email">
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              aria-invalid={error ? true : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>

          <Field
            label="Password"
            htmlFor="auth-password"
            hint={mode === "signup" ? "Minimum 8 characters" : undefined}
          >
            <PasswordInput
              id="auth-password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? 8 : 1}
              required
              aria-invalid={error ? true : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </Field>

          {mode === "signup" && (
            <Field label="Confirm password" htmlFor="auth-confirm">
              <PasswordInput
                id="auth-confirm"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
              />
            </Field>
          )}

          {error && (
            <Notice tone="danger" className="text-[13px]">
              {error}
            </Notice>
          )}

          <Button type="submit" loading={busy} className="w-full" size="lg">
            {busy ? "Please wait…" : mode === "signup" ? "Create Account" : "Log In"}
          </Button>
        </form>

        <p className="mt-5 text-center text-[13px] text-ink-muted lg:text-left">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="font-bold text-forest hover:underline"
              >
                Log in
              </button>
            </>
          ) : (
            <>
              New to Zuno?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className="font-bold text-forest hover:underline"
              >
                Create an account
              </button>
            </>
          )}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[12px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="shield" className="h-3.5 w-3.5 text-forest" />
            Secured with scrypt password hashing and HttpOnly sessions.
          </span>
          <Link href="/welcome" className={buttonClassName("ghost", "sm", "h-8 px-2.5 text-[12px]")}>
            Explore Zuno
          </Link>
        </div>
      </section>
    </div>
  );
}
