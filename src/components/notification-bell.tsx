"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { NotificationView } from "@/lib/notifications";
import { Icon } from "./icons";
import { useApp } from "./providers";

export function NotificationBell() {
  const { userEmail } = useApp();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recent, setRecent] = useState<NotificationView[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (reconcile = false) => {
    if (!userEmail) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/notifications?limit=6${reconcile ? "&reconcile=1" : ""}`);
      if (res.ok) {
        const d = await res.json();
        setUnreadCount(Number(d.unreadCount) || 0);
        setRecent(Array.isArray(d.notifications) ? d.notifications : []);
      }
    } catch {
      // keep silent in header
    } finally {
      setLoading(false);
    }
  }, [userEmail]);

  useEffect(() => {
    if (!userEmail) return;
    load(false);
  }, [userEmail, load]);

  if (!userEmail) return null;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) await load(true);
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={toggle}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface-sunk text-ink-secondary transition duration-150 hover:border-forest/40 hover:bg-mint hover:text-deep"
      >
        <Icon name="bell" className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-extrabold text-white shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute right-0 top-12 z-50 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-line bg-white shadow-[var(--shadow-floating)]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-[13px] font-extrabold text-deep">Notifications</p>
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="text-[12px] font-bold text-forest hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-line">
              {loading && recent.length === 0 ? (
                <p className="px-4 py-6 text-center text-[12px] text-ink-muted">Loading…</p>
              ) : recent.length === 0 ? (
                <p className="px-4 py-6 text-center text-[12px] text-ink-muted">You&apos;re all caught up.</p>
              ) : (
                recent.map((n) => (
                  <Link
                    key={n.id}
                    href={n.actionUrl ?? "/notifications"}
                    onClick={() => setOpen(false)}
                    className={`block px-4 py-3 transition hover:bg-surface-sunk ${n.read ? "bg-white" : "bg-mint/45"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-bold text-deep">{n.title}</p>
                      {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-coral" aria-label="Unread" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-secondary">{n.body}</p>
                    <p className="mt-1 text-[10px] text-ink-subtle">
                      {new Date(n.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
