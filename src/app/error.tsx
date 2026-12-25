"use client";
import Link from "next/link";
import { Icon } from "@/components/icons";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto my-14 max-w-md rounded-2xl border border-line bg-white p-10 text-center shadow-[var(--shadow-card)]"
    >
      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-danger-200 bg-danger-50 text-danger">
        <Icon name="alert" className="h-5 w-5" />
      </span>
      <h1 className="text-xl font-extrabold text-ink">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {error.message || "We hit an unexpected issue while loading this page."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="h-11 rounded-xl bg-forest px-5 text-sm font-bold text-white transition hover:bg-deep"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-5 text-sm font-semibold text-ink transition hover:bg-canvas"
        >
          Back home
        </Link>
      </div>
    </div>
  );
}
