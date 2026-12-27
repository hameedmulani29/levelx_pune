"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChatBox, DEFAULT_SUGGESTIONS, type ChatResponse, type Turn } from "@/components/chat";
import { Icon } from "@/components/icons";
import { useApp, useCart } from "@/components/providers";
import { Sheet } from "@/components/sheet";
import { Badge, Button, EmptyState, Input, Notice, PageHeader, Skeleton } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui-client";
import type { CartLine } from "@/lib/types";

interface ConversationItem {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
  messageCount: number;
}

export default function AssistantPage() {
  const { userEmail, aiEnabled, location, openPanel, notify } = useApp();
  const cart = useCart();
  const router = useRouter();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [history, setHistory] = useState<Turn[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLatest = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/ai/history");
      if (!res.ok) {
        setError("Could not load your conversations.");
        return;
      }
      const d = await res.json();
      setConversations(Array.isArray(d.conversations) ? d.conversations : []);
      setActiveId(d.conversationId ?? null);
      setHistory(Array.isArray(d.messages) ? (d.messages as Turn[]) : []);
    } catch {
      setError("Network error while loading conversations.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!userEmail) {
      setLoaded(true);
      return;
    }
    loadLatest();
  }, [userEmail, loadLatest]);

  async function selectConversation(id: string) {
    setDrawerOpen(false);
    setError(null);
    try {
      const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`);
      if (!res.ok) {
        notify("Could not load conversation", "error");
        return;
      }
      const d = await res.json();
      setActiveId(d.conversation.id);
      setHistory(Array.isArray(d.messages) ? (d.messages as Turn[]) : []);
    } catch {
      notify("Network error while switching conversation", "error");
    }
  }

  function startNewConversation() {
    setDrawerOpen(false);
    setActiveId(null);
    setHistory([]);
    setConfirmDeleteId(null);
    setRenamingId(null);
  }

  async function submitRename(id: string) {
    const clean = renameDraft.trim();
    if (!clean) {
      setRenamingId(null);
      return;
    }
    const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: clean }),
    });
    if (res.ok) {
      const { conversation } = await res.json();
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title: conversation.title } : c)));
      notify("Conversation renamed", "success");
    } else {
      notify("Could not rename conversation", "error");
    }
    setRenamingId(null);
  }

  async function confirmDelete() {
    const id = confirmDeleteId;
    if (!id) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (activeId === id) {
          setActiveId(null);
          setHistory([]);
        }
        notify("Conversation deleted", "success");
      } else {
        notify("Could not delete conversation", "error");
      }
    } catch {
      notify("Network error while deleting conversation", "error");
    } finally {
      setDeleting(false);
      setConfirmDeleteId(null);
    }
  }

  async function send(turns: { role: "user" | "assistant"; content: string }[]): Promise<ChatResponse> {
    if (!location?.storeId) {
      openPanel("location");
      throw new Error("Please select your delivery location first so I can check live store stock.");
    }
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        conversationId: activeId,
        messages: turns,
        cart: cart.items.map(({ variantId, qty }) => ({ variantId, qty })),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Assistant temporarily unavailable.");

    const lines = data.cart as CartLine[];
    const priceRes = await fetch("/api/cart/price", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines, tip: cart.tip, donate: cart.donate }),
    });
    if (priceRes.ok) {
      const priced = await priceRes.json();
      const known = new Map<number, { name: string; price: number; emoji: string; unit: string }>(
        priced.bill.lines.map((l: { variantId: number; name: string; unitPrice: number; emoji: string; unit: string }) => [
          l.variantId,
          { name: l.name, price: l.unitPrice, emoji: l.emoji, unit: l.unit },
        ]),
      );
      cart.replaceLines(lines, known);
    }

    if (data.conversationId) {
      const cid = data.conversationId as string;
      const now = new Date().toISOString();
      setActiveId(cid);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === cid);
        if (exists) {
          return prev
            .map((c) =>
              c.id === cid
                ? { ...c, title: data.title ?? c.title, updatedAt: now, lastMessageAt: now, messageCount: c.messageCount + 2 }
                : c,
            )
            .sort((a, b) => (b.lastMessageAt ?? b.updatedAt).localeCompare(a.lastMessageAt ?? a.updatedAt));
        }
        return [
          {
            id: cid,
            title: (data.title as string) || "Shopping chat",
            createdAt: now,
            updatedAt: now,
            lastMessageAt: now,
            messageCount: 2,
          },
          ...prev,
        ];
      });
    }

    if (data.uiActions?.some((a: { type: string }) => a.type === "open_checkout")) {
      router.push("/checkout");
    }

    return {
      reply: data.reply as string,
      products: Array.isArray(data.products) ? data.products : undefined,
      toolsUsed: Array.isArray(data.toolsUsed) ? (data.toolsUsed as string[]) : undefined,
      toolExecutions: Array.isArray(data.toolExecutions) ? data.toolExecutions : undefined,
      mode: data.mode,
      conversationId: data.conversationId ?? null,
      title: data.title ?? null,
    };
  }

  if (!userEmail) {
    return (
      <div className="py-10">
        <EmptyState
          icon="sparkles"
          title="Sign in for your personal AI assistant"
          description="Zuno saves your conversations, goals, budget, and past recommendations across reloads."
          action={{ label: "Log in / Sign up", href: "/login?next=/assistant" }}
        />
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col gap-3 p-3">
      <Button size="sm" variant="ai-solid" onClick={startNewConversation} className="w-full justify-center">
        <Icon name="plus" className="h-3.5 w-3.5" />
        New conversation
      </Button>
      <div className="flex-1 space-y-1.5 overflow-y-auto">
        {conversations.length === 0 ? (
          <p className="rounded-xl bg-surface-sunk px-3 py-4 text-center text-[12px] text-ink-muted">
            Your saved conversations will appear here.
          </p>
        ) : (
          conversations.map((c) => {
            const isActive = c.id === activeId;
            return (
              <div
                key={c.id}
                className={`rounded-xl border p-2.5 transition duration-[var(--duration-fast)] ${
                  isActive ? "border-lavender bg-lavender-50" : "border-line bg-white hover:border-lavender/50"
                }`}
              >
                {renamingId === c.id ? (
                  <form
                    className="flex gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitRename(c.id);
                    }}
                  >
                    <Input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="h-8 px-2 text-[12px]"
                      autoFocus
                      aria-label="Rename conversation"
                    />
                    <Button type="submit" size="sm" className="h-8 px-2 text-[11px]">
                      Save
                    </Button>
                  </form>
                ) : (
                  <button type="button" onClick={() => selectConversation(c.id)} className="w-full text-left">
                    <p className="truncate text-[13px] font-bold text-ink">{c.title}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {c.messageCount} msg{c.messageCount === 1 ? "" : "s"} ·{" "}
                      {new Date(c.lastMessageAt ?? c.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </p>
                  </button>
                )}

                {renamingId !== c.id && (
                  <div className="mt-1.5 flex gap-1 text-[11px] font-semibold text-ink-muted">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(c.id);
                        setRenameDraft(c.title);
                      }}
                      className="rounded-md px-1.5 py-0.5 transition hover:bg-surface-sunk hover:text-ink"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(c.id)}
                      className="rounded-md px-1.5 py-0.5 transition hover:bg-danger-50 hover:text-danger"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow={
          <Badge tone="ai">
            <Icon name="sparkles" className="h-3 w-3" />
            {aiEnabled ? "AI-powered · Persistent context" : "Deterministic fallback · Persistent context"}
          </Badge>
        }
        title="Zuno AI Assistant"
        description="A shopping workspace that resumes past conversations with live-revalidated product cards and tool metadata."
        actions={
          <Button variant="outline" size="sm" onClick={() => setDrawerOpen(true)} className="md:hidden">
            History ({conversations.length})
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" className="text-[13px]">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={loadLatest} className="font-bold underline">
              Retry
            </button>
          </span>
        </Notice>
      )}

      <div className="grid gap-4 md:grid-cols-[272px_1fr]">
        <aside className="hidden h-[70vh] min-h-[480px] overflow-hidden rounded-panel border border-line bg-surface shadow-[var(--shadow-card)] md:block">
          {sidebarContent}
        </aside>

        <section className="h-[70vh] min-h-[480px] overflow-hidden rounded-panel border border-lavender-200 bg-white shadow-[var(--shadow-card)]">
          {loaded ? (
            <ChatBox
              conversationKey={activeId ?? "new"}
              intro="Hey! I'm your Zuno shopping assistant. I can help you plan groceries, discover products, stay within your budget and make smarter everyday shopping decisions."
              suggestions={DEFAULT_SUGGESTIONS}
              initialTurns={history}
              onClear={startNewConversation}
              send={send}
            />
          ) : (
            <div className="space-y-3 p-4" role="status" aria-label="Loading conversations">
              <Skeleton className="h-16 w-2/3 rounded-2xl" />
              <Skeleton className="ml-auto h-12 w-1/2 rounded-2xl" />
              <Skeleton className="h-24 w-3/4 rounded-2xl" />
            </div>
          )}
        </section>
      </div>

      <Sheet
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Conversations"
        subtitle="Switch, rename, or start a new chat"
      >
        {sidebarContent}
      </Sheet>

      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={confirmDelete}
        title="Delete conversation?"
        description="This permanently removes the saved conversation and its messages. Your current basket is not affected."
        confirmLabel="Delete conversation"
        destructive
        loading={deleting}
      />
    </div>
  );
}
