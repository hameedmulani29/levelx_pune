"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/providers";
import { Badge, Button, EmptyState, Notice, Skeleton } from "@/components/ui";
import type { NotificationCategory, NotificationView } from "@/lib/notifications";

const CATEGORIES: { id: NotificationCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "orders", label: "Orders" },
  { id: "restock", label: "Restock" },
  { id: "budget", label: "Budget" },
  { id: "system", label: "System" },
];

export default function NotificationsPage() {
  const { userEmail, notify } = useApp();
  const [items, setItems] = useState<NotificationView[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [category, setCategory] = useState<NotificationCategory | "all">("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (opts: { offset?: number; append?: boolean; reconcile?: boolean } = {}) => {
      if (!userEmail) {
        setLoading(false);
        return;
      }
      if (opts.append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          category,
          limit: "20",
          offset: String(opts.offset ?? 0),
        });
        if (unreadOnly) qs.set("unread", "1");
        if (opts.reconcile) qs.set("reconcile", "1");
        const res = await fetch(`/api/notifications?${qs.toString()}`);
        if (!res.ok) {
          setError("Could not load your notifications.");
          return;
        }
        const d = await res.json();
        const nextItems = Array.isArray(d.notifications) ? (d.notifications as NotificationView[]) : [];
        setItems((prev) => (opts.append ? [...prev, ...nextItems] : nextItems));
        setUnreadCount(Number(d.unreadCount) || 0);
        setHasMore(Boolean(d.hasMore));
      } catch {
        setError("Network error while loading notifications.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [userEmail, category, unreadOnly],
  );

  useEffect(() => {
    load({ reconcile: true });
  }, [load]);

  async function markRead(id: number) {
    const res = await fetch(`/api/notifications/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ read: true }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true, readAt: new Date().toISOString() } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
  }

  async function dismiss(id: number) {
    const target = items.find((n) => n.id === id);
    const res = await fetch(`/api/notifications/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dismiss: true }),
    });
    if (res.ok) {
      setItems((prev) => prev.filter((n) => n.id !== id));
      if (target && !target.read) setUnreadCount((c) => Math.max(0, c - 1));
      notify("Notification dismissed", "info");
    }
  }

  async function markAllRead() {
    const res = await fetch("/api/notifications/read-all", { method: "POST" });
    if (res.ok) {
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      notify("All notifications marked as read", "success");
    }
  }

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="bell"
          title="Sign in to view notifications"
          description="Stay updated on order progress, budget thresholds, and restock reminders."
          action={{ label: "Log in / Sign up", href: "/login?next=/notifications" }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="brand" className="mb-2">In-app notifications</Badge>
          <h1 className="text-page-title text-deep">Notification Center</h1>
          <p className="text-supporting mt-0.5">
            {unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}` : "All caught up"} ·{" "}
            <Link href="/account#notifications" className="font-bold text-forest hover:underline">
              Manage preferences
            </Link>
          </p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            Mark all as read
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Notification categories">
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(c.id)}
                className={`min-h-9 rounded-full border px-3.5 text-[12px] font-bold transition ${
                  active ? "border-forest bg-mint text-deep" : "border-line bg-white text-ink-secondary hover:border-forest/40"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setUnreadOnly((v) => !v)}
          aria-pressed={unreadOnly}
          className={`min-h-9 rounded-full border px-3.5 text-[12px] font-bold transition ${
            unreadOnly ? "border-coral bg-coral-50 text-coral-700" : "border-line bg-white text-ink-secondary hover:border-forest/40"
          }`}
        >
          Unread only
        </button>
      </div>

      {error && (
        <Notice tone="danger">
          {error}{" "}
          <button type="button" onClick={() => load()} className="ml-2 font-bold underline">
            Retry
          </button>
        </Notice>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="check-circle"
          title="No notifications here"
          description={unreadOnly ? "You have no unread notifications in this category." : "Useful updates about your orders, budget, and restocks will appear here."}
          action={{ label: "Browse groceries", href: "/" }}
        />
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-2xl border p-4 shadow-[var(--shadow-card)] transition ${
                n.read ? "border-line bg-surface" : "border-forest/35 bg-mint/45"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={n.category === "budget" ? "warning" : n.category === "restock" ? "brand" : "neutral"}>
                      {n.category}
                    </Badge>
                    {!n.read && <span className="h-2 w-2 rounded-full bg-coral" aria-label="Unread" />}
                    <h2 className="text-[14px] font-extrabold text-deep">{n.title}</h2>
                  </div>
                  <p className="text-[13px] leading-5 text-ink-secondary">{n.body}</p>
                  <p className="text-[11px] text-ink-subtle">
                    {new Date(n.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {n.actionUrl && (
                    <Link
                      href={n.actionUrl}
                      onClick={() => !n.read && markRead(n.id)}
                      className="rounded-lg bg-forest px-3 py-1.5 text-[12px] font-bold text-white hover:bg-deep"
                    >
                      Open
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-bold text-ink-secondary hover:border-forest/40"
                    >
                      Mark read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismiss(n.id)}
                    className="rounded-lg px-2 py-1.5 text-[12px] font-semibold text-ink-muted hover:bg-surface-sunk hover:text-danger"
                    aria-label="Dismiss notification"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" loading={loadingMore} onClick={() => load({ offset: items.length, append: true })}>
            Load more
          </Button>
        </div>
      )}

      <p className="text-center text-[11px] text-ink-subtle">
        Notifications are delivered in-app when you open or refresh Zuno (no push, email, or SMS).
      </p>
    </div>
  );
}
