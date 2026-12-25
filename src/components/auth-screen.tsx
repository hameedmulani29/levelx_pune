"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "./providers";
import { BrandMark, Button, Field, Input, Notice } from "./ui";
import { PasswordInput } from "./ui-client";

export function AuthScreen({ initialMode = "login" }: { initialMode?: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const { userEmail } = useApp();
  const modeParam = params.get("mode");
  const next = params.get("next") ?? "/";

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
    <div className="mx-auto my-8 max-w-md rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:my-12 sm:p-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <Link href="/welcome" aria-label="Explore Zuno landing page">
          <BrandMark size="md" />
        </Link>
        <h1 className="text-section-title mt-5 text-deep">
          {mode === "signup" ? "Create your Zuno account." : "Welcome back."}
        </h1>
        <p className="mt-1.5 text-[14px] text-ink-muted">
          {mode === "signup"
            ? "Your smarter shopping journey starts here."
            : "Pick up where your smarter shopping journey left off."}
        </p>
      </div>

      <div className="mb-5 grid grid-cols-2 rounded-xl border border-line bg-surface-sunk p-1 text-[13px] font-bold">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          aria-pressed={mode === "login"}
          className={`h-10 rounded-lg transition duration-150 ${
            mode === "login" ? "bg-white text-deep shadow-xs" : "text-ink-muted hover:text-ink"
          }`}
        >
          Log in
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            setError(null);
          }}
          aria-pressed={mode === "signup"}
          className={`h-10 rounded-lg transition duration-150 ${
            mode === "signup" ? "bg-white text-deep shadow-xs" : "text-ink-muted hover:text-ink"
          }`}
        >
          Sign up
        </button>
      </div>

      <form onSubmit={submit} className="space-y-4">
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

      <p className="mt-5 text-center text-[13px] text-ink-muted">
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

      <p className="mt-4 border-t border-line pt-4 text-center text-[11px] text-ink-subtle">
        Secured with scrypt password hashing and HttpOnly SQLite sessions.
      </p>
    </div>
  );
}
