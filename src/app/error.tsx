"use client";
import Link from "next/link";
import { Button, ErrorState, buttonClassName } from "@/components/ui";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Something went wrong"
      description={error.message || "We hit an unexpected issue while loading this page."}
    >
      <Button onClick={reset}>Try again</Button>
      <Link href="/" className={buttonClassName("outline", "md")}>
        Back home
      </Link>
    </ErrorState>
  );
}
