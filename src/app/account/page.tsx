"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { useApp } from "@/components/providers";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionCard,
  Select,
  Skeleton,
} from "@/components/ui";
import { ConfirmDialog, Toggle } from "@/components/ui-client";
import { COMMON_TIMEZONES } from "@/lib/timezone";

interface NotifPrefs {
  restockEnabled: boolean;
  ordersEnabled: boolean;
  budgetEnabled: boolean;
  systemEnabled: boolean;
  timezone: string;
}

interface Profile {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  createdAt: string;
}

interface Address {
  id: number;
  label: string;
  line1: string;
  area: string;
}

const QUICK_LINKS: { href: string; icon: IconName; title: string; sub: string; ai?: boolean }[] = [
  { href: "/onboarding", icon: "target", title: "Goals & preferences", sub: "Goals, diet & exclusions" },
  { href: "/assistant", icon: "sparkles", title: "AI Assistant", sub: "Chat & history", ai: true },
  { href: "/budget", icon: "wallet", title: "My Budget", sub: "Limits & category spend" },
  { href: "/restock", icon: "refresh", title: "Restock reminders", sub: "Cycles & snoozes" },
  { href: "/orders", icon: "package", title: "My Orders", sub: "History & tracking" },
  { href: "/account/hidden-products", icon: "eye-off", title: "Hidden products", sub: "Recommendation feedback" },
  { href: "/checkout", icon: "shopping-bag", title: "Checkout", sub: "Review current cart" },
];

export default function AccountPage() {
  const { userEmail, notify } = useApp();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [deleteTargetAddr, setDeleteTargetAddr] = useState<Address | null>(null);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotifPrefs | null>(null);
  const [savingNotifPrefs, setSavingNotifPrefs] = useState(false);

  useEffect(() => {
    if (!userEmail) {
      setLoading(false);
      return;
    }
    Promise.all([fetch("/api/account"), fetch("/api/addresses"), fetch("/api/notifications/preferences")])
      .then(async ([pRes, aRes, nRes]) => {
        if (pRes.ok) {
          const pd = await pRes.json();
          if (pd.profile) {
            setProfile(pd.profile);
            setNameInput(pd.profile.name ?? "");
            setPhoneInput(pd.profile.phone ?? "");
          }
        }
        if (aRes.ok) {
          const ad = await aRes.json();
          setAddresses(ad.addresses ?? []);
        }
        if (nRes.ok) {
          const nd = await nRes.json();
          if (nd.preferences) setNotifPrefs(nd.preferences as NotifPrefs);
        }
      })
      .finally(() => setLoading(false));
  }, [userEmail]);

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="user"
          title="Sign in to your account"
          description="Manage your profile, goals, budget, restock reminders, saved addresses, and orders."
          action={{ label: "Log in / Sign up", href: "/login?next=/account" }}
        />
      </div>
    );
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: nameInput, phone: phoneInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error ?? "Could not update profile", "error");
        return;
      }
      setProfile(data.profile);
      setEditing(false);
      notify("Profile updated", "success");
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  }

  async function confirmRemoveAddress() {
    if (!deleteTargetAddr) return;
    const res = await fetch(`/api/addresses?id=${deleteTargetAddr.id}`, { method: "DELETE" });
    if (res.ok) {
      setAddresses((a) => a.filter((x) => x.id !== deleteTargetAddr.id));
      notify("Address removed", "success");
    } else {
      notify("Could not delete address", "error");
    }
    setDeleteTargetAddr(null);
  }

  async function confirmDeleteAccount() {
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE" }),
      });
      if (!res.ok) {
        notify("Could not delete account", "error");
        return;
      }
      notify("Account deleted", "info");
      router.replace("/welcome");
      router.refresh();
    } finally {
      setDeletingAccount(false);
      setDeleteAccountOpen(false);
    }
  }

  async function updateNotifPref(patch: Partial<NotifPrefs>) {
    setSavingNotifPrefs(true);
    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        notify("Could not save notification preferences", "error");
        return;
      }
      const d = await res.json();
      setNotifPrefs(d.preferences as NotifPrefs);
      notify("Preferences saved", "success");
    } finally {
      setSavingNotifPrefs(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    // Full navigation guarantees the cleared session is reflected everywhere.
    window.location.replace("/welcome");
  }

  const displayName = profile?.name || userEmail.split("@")[0];

  return (
    <div className="mx-auto max-w-3xl space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow={<Badge tone="brand">Account</Badge>}
        title="Profile & Settings"
        description="Manage your personal details, preferences, addresses, and account security."
      />

      {/* Profile Overview */}
      <section className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-forest text-xl font-extrabold text-lime" aria-hidden>
              {displayName[0]?.toUpperCase() ?? "Z"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[18px] font-extrabold text-deep">{displayName}</p>
              <p className="truncate text-[13px] text-ink-muted">{userEmail}</p>
              {profile?.createdAt && (
                <p className="mt-0.5 text-[11px] text-ink-subtle">
                  Member since {new Date(profile.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                </p>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
              {editing ? "Close" : "Edit profile"}
            </Button>
            <Button variant="ghost" size="sm" onClick={logout} className="text-danger hover:bg-danger-50 hover:text-danger">
              Log out
            </Button>
          </div>
        </div>

        {editing && (
          <form onSubmit={saveProfile} className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
            <Field label="Display name" htmlFor="prof-name">
              <Input
                id="prof-name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your name"
                maxLength={80}
              />
            </Field>
            <Field label="Phone number (optional)" htmlFor="prof-phone">
              <Input
                id="prof-phone"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+91 ..."
                maxLength={20}
              />
            </Field>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={savingProfile}>
                Save changes
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* Quick navigation cards */}
      <nav aria-label="Account sections">
        <h2 className="text-section-title mb-3 text-deep">Your Zuno</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {QUICK_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center gap-3 rounded-2xl border p-4 shadow-[var(--shadow-card)] transition duration-150 hover:-translate-y-0.5 ${
                item.ai
                  ? "border-lavender-200 bg-lavender-50 hover:border-lavender"
                  : "border-line bg-surface hover:border-forest/35"
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  item.ai ? "bg-white text-lavender-700" : "bg-mint text-forest"
                }`}
                aria-hidden
              >
                <Icon name={item.icon} className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold text-ink">{item.title}</p>
                <p className="truncate text-[12px] text-ink-muted">{item.sub}</p>
              </div>
              <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-ink-subtle transition group-hover:text-forest" />
            </Link>
          ))}
        </div>
      </nav>

      {/* Saved Addresses */}
      <SectionCard
        title="Saved addresses"
        action={<Badge tone="neutral">{addresses.length}</Badge>}
      >
        {loading ? (
          <div className="space-y-2" role="status" aria-label="Loading addresses">
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-12 rounded-xl" />
          </div>
        ) : addresses.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line-strong bg-surface-sunk p-4 text-[13px] text-ink-muted">
            No saved addresses yet. Add one during checkout.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {addresses.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-[14px]">
                <span className="flex min-w-0 items-start gap-2.5">
                  <Icon name="map-pin" className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                  <span className="min-w-0">
                    <b className="text-ink">{a.label}</b>
                    <span className="ml-1.5 text-ink-muted">
                      {a.line1}
                      {a.area ? `, ${a.area}` : ""}
                    </span>
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteTargetAddr(a)}
                  className="h-9 shrink-0 px-2.5 text-[12px] text-danger hover:bg-danger-50 hover:text-danger"
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* Notification Preferences & Timezone */}
      <section id="notifications" className="rounded-panel border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-section-title text-deep">Notification preferences</h2>
            <p className="text-supporting mt-0.5">
              Choose which in-app updates you want to receive. Historical notifications stay intact.
            </p>
          </div>
          <Link
            href="/notifications"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-bold text-forest transition hover:bg-mint"
          >
            Open center <Icon name="chevron-right" className="h-3.5 w-3.5" />
          </Link>
        </div>

        {notifPrefs ? (
          <div className="space-y-3">
            {(
              [
                { key: "ordersEnabled", label: "Order updates", sub: "Placed, packed, dispatched, delivered & cancelled" },
                { key: "restockEnabled", label: "Restock reminders", sub: "Items transitioning to due soon or overdue" },
                { key: "budgetEnabled", label: "Budget alerts", sub: "70%, 90%, and 100% spending threshold alerts" },
                { key: "systemEnabled", label: "System updates", sub: "Important app-level information" },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-ink">{item.label}</p>
                  <p className="text-[11px] text-ink-muted">{item.sub}</p>
                </div>
                <Toggle
                  checked={notifPrefs[item.key]}
                  disabled={savingNotifPrefs}
                  onChange={(next) => updateNotifPref({ [item.key]: next })}
                  label={item.label}
                />
              </div>
            ))}

            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
              <div>
                <p className="text-label text-ink">Timezone for periods &amp; alerts</p>
                <p className="mt-0.5 text-[12px] text-ink-muted">
                  Controls daily, weekly, and monthly budget &amp; restock boundaries.
                </p>
              </div>
              <Select
                value={notifPrefs.timezone}
                disabled={savingNotifPrefs}
                onChange={(e) => updateNotifPref({ timezone: e.target.value })}
                className="w-auto min-w-52 text-[13px] font-bold"
                aria-label="User timezone"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        ) : (
          <Skeleton className="h-32 rounded-2xl" />
        )}
      </section>

      {/* Privacy & Security */}
      <SectionCard title="Privacy & security">
        <p className="text-[13px] leading-5 text-ink-muted">
          Passwords are stored with salted scrypt hashing and sessions use HttpOnly cookies in SQLite. Dietary &amp;
          allergy exclusions are optional and never inferred.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div>
            <p className="text-[14px] font-bold text-danger">Delete account</p>
            <p className="text-[12px] text-ink-muted">Permanently removes your account, goals, budgets, orders, and chat history.</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDeleteAccountOpen(true)}
            className="border-danger-200 text-danger hover:bg-danger-50"
          >
            Delete account
          </Button>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={Boolean(deleteTargetAddr)}
        onClose={() => setDeleteTargetAddr(null)}
        onConfirm={confirmRemoveAddress}
        title="Delete address?"
        description={`Remove "${deleteTargetAddr?.label ?? ""}" from your saved delivery addresses?`}
        confirmLabel="Delete"
        destructive
      />

      <ConfirmDialog
        open={deleteAccountOpen}
        onClose={() => setDeleteAccountOpen(false)}
        onConfirm={confirmDeleteAccount}
        title="Delete your Zuno account?"
        description="This permanently deletes your profile, saved addresses, goals, budgets, order history, restock reminders, and AI chat history. This cannot be undone."
        confirmLabel="Permanently delete"
        destructive
        loading={deletingAccount}
      />
    </div>
  );
}
