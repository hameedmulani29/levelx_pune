import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="py-12">
      <EmptyState
        icon="search"
        title="Page not found"
        description="We couldn't find what you were looking for. It may have moved or sold out."
        action={{ label: `Browse ${APP_NAME}`, href: "/" }}
      />
      <p className="mt-4 text-center text-xs text-ink-muted">
        Or jump straight to{" "}
        <Link href="/s?q=milk" className="font-semibold text-brand-700 hover:underline">
          popular groceries
        </Link>
        .
      </p>
    </div>
  );
}
