"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/config";
import type { CartLine, ProductCard } from "@/lib/types";
import { Icon } from "./icons";
import { ProductVisual } from "./product-visual";
import { rupees, useApp, useCart } from "./providers";
import { Sheet } from "./sheet";
import { Badge, Button, buttonClassName } from "./ui";

export interface ChatProduct extends ProductCard {
  snapshotPrice?: number;
  priceChanged?: boolean;
  unavailable?: boolean;
  reason?: string;
}

export interface ToolExecutionView {
  name: string;
  status: "ok" | "error";
  summary?: string;
  at: string;
}

export interface Turn {
  id?: number;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
  products?: ChatProduct[];
  toolsUsed?: string[];
  toolExecutions?: ToolExecutionView[];
  mode?: "llm" | "deterministic_fallback";
  error?: boolean;
}

export interface ChatResponse {
  reply: string;
  products?: ChatProduct[];
  toolsUsed?: string[];
  toolExecutions?: ToolExecutionView[];
  mode?: "llm" | "deterministic_fallback";
  conversationId?: string | null;
  title?: string | null;
}

export function ChatBox({
  intro,
  suggestions,
  initialPrompt,
  initialTurns,
  conversationKey,
  onClear,
  onInitialPromptConsumed,
  send,
}: {
  intro: string;
  suggestions: string[];
  initialPrompt?: string | null;
  initialTurns?: Turn[];
  conversationKey?: string;
  onClear?: () => void | Promise<void>;
  onInitialPromptConsumed?: () => void;
  send: (history: { role: "user" | "assistant"; content: string }[]) => Promise<string | ChatResponse>;
}) {
  const [turns, setTurns] = useState<Turn[]>(initialTurns ?? []);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastAutoPromptRef = useRef<string | null>(null);
  const lastKeyRef = useRef<string | undefined>(conversationKey);

  useEffect(() => {
    if (conversationKey !== lastKeyRef.current) {
      lastKeyRef.current = conversationKey;
      setTurns(initialTurns ?? []);
      lastAutoPromptRef.current = null;
      return;
    }
    if (initialTurns && initialTurns.length > 0 && turns.length === 0) {
      setTurns(initialTurns);
    }
  }, [conversationKey, initialTurns, turns.length]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, busy]);

  const submit = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || busy) return;
      const nextTurns: Turn[] = [...turns, { role: "user", content: clean }];
      setTurns(nextTurns);
      setInput("");
      setBusy(true);
      try {
        const res = await send(nextTurns.map(({ role, content }) => ({ role, content })));
        if (typeof res === "string") {
          setTurns([...nextTurns, { role: "assistant", content: res }]);
        } else {
          setTurns([
            ...nextTurns,
            {
              role: "assistant",
              content: res.reply,
              createdAt: new Date().toISOString(),
              products: res.products,
              toolsUsed: res.toolsUsed,
              toolExecutions: res.toolExecutions,
              mode: res.mode,
            },
          ]);
        }
      } catch (e) {
        setTurns([
          ...nextTurns,
          { role: "assistant", content: (e as Error).message || "Something went wrong. Please try again.", error: true },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, send, turns],
  );

  useEffect(() => {
    if (!initialPrompt || lastAutoPromptRef.current === initialPrompt) return;
    lastAutoPromptRef.current = initialPrompt;
    onInitialPromptConsumed?.();
    submit(initialPrompt);
  }, [initialPrompt, onInitialPromptConsumed, submit]);

  return (
    <div className="flex h-full flex-col bg-canvas">
      <div ref={listRef} className="flex-1 space-y-3.5 overflow-y-auto p-4" aria-live="polite" aria-relevant="additions">
        <AssistantBubble content={intro} />

        {turns.length === 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-eyebrow text-lavender-700">Suggested prompts</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submit(s)}
                  className="min-h-9 rounded-xl border border-lavender-200 bg-white px-3.5 py-1.5 text-left text-[12px] font-semibold text-ink transition duration-[var(--duration-fast)] hover:border-lavender hover:bg-lavender-50 hover:text-lavender-700"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[82%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-lavender px-3.5 py-2.5 text-[14px] font-semibold leading-5 text-ink shadow-xs">
                {t.content}
              </p>
            </div>
          ) : (
            <AssistantBubble
              key={t.id ?? i}
              content={t.content}
              products={t.products}
              toolsUsed={t.toolsUsed}
              toolExecutions={t.toolExecutions}
              mode={t.mode}
              createdAt={t.createdAt}
              error={t.error}
            />
          ),
        )}

        {busy && (
          <div className="flex items-start gap-2" role="status">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-lavender-200 bg-lavender-50 text-lavender-700">
              <Icon name="sparkles" className="h-3.5 w-3.5" />
            </span>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-lavender-200 bg-white px-4 py-3 text-[12px] text-ink-muted shadow-xs">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-lavender [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-lavender [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-lavender" />
              <span className="ml-1 font-medium">Checking live store catalog…</span>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-line bg-white p-3">
        {turns.length > 0 && (
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={async () => {
                setTurns([]);
                lastAutoPromptRef.current = null;
                await onClear?.();
              }}
              className="min-h-8 rounded-lg px-2.5 text-[11px] font-bold text-ink-muted transition hover:bg-surface-sunk hover:text-ink"
            >
              New conversation
            </button>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask for groceries, recipes, or a budget list…"
            className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface-sunk px-3.5 text-[14px] font-medium text-ink placeholder:text-ink-subtle outline-none transition duration-[var(--duration-fast)] focus:border-lavender focus:bg-white focus:ring-2 focus:ring-lavender/20"
            aria-label="Message"
          />
          <Button type="submit" variant="ai-solid" disabled={busy || !input.trim()} loading={busy} className="shrink-0">
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}

function AssistantBubble({
  content,
  products,
  toolsUsed,
  toolExecutions,
  mode,
  createdAt,
  error,
}: {
  content: string;
  products?: ChatProduct[];
  toolsUsed?: string[];
  toolExecutions?: ToolExecutionView[];
  mode?: "llm" | "deterministic_fallback";
  createdAt?: string;
  error?: boolean;
}) {
  const chips: ToolExecutionView[] = toolExecutions?.length
    ? toolExecutions
    : (toolsUsed ?? []).map((name) => ({ name, status: "ok" as const, at: "" }));

  return (
    <div className="flex items-start gap-2">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
          error ? "border-danger-200 bg-danger-50 text-danger" : "border-lavender-200 bg-lavender-50 text-lavender-700"
        }`}
        aria-hidden
      >
        <Icon name={error ? "alert" : "sparkles"} className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 max-w-[85%] space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`text-[10px] font-bold uppercase tracking-wider ${error ? "text-danger" : "text-lavender-700"}`}>
            {error ? "Notice" : `${APP_NAME} AI`}
          </span>
          {mode === "deterministic_fallback" && <Badge tone="neutral">Deterministic fallback</Badge>}
          {chips.map((tool, idx) => (
            <span
              key={`${tool.name}-${idx}`}
              title={tool.summary}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                tool.status === "error"
                  ? "border-danger-200 bg-danger-50 text-danger"
                  : "border-lavender-200 bg-lavender-50 text-lavender-700"
              }`}
            >
              <Icon name={tool.status === "error" ? "alert" : "check"} className="h-2.5 w-2.5" />
              {tool.name}
            </span>
          ))}
          {createdAt && (
            <span className="text-[10px] text-ink-subtle">
              {new Date(createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>
        <p
          role={error ? "alert" : undefined}
          className={`whitespace-pre-wrap rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[14px] leading-5 shadow-xs ${
            error ? "border border-danger-200 bg-danger-50 text-danger" : "border border-line bg-white text-ink"
          }`}
        >
          {content}
        </p>
        {products && products.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-forest">
              <span className="h-1.5 w-1.5 rounded-full bg-forest" />
              Revalidated against live store catalog · tap Add to confirm
            </p>
            {products.map((p) => (
              <ChatProductCard key={p.variantId} card={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ChatProductCard({ card }: { card: ChatProduct }) {
  const { qtyOf, setQty } = useCart();
  const qty = qtyOf(card.variantId);
  const limit = Math.min(card.stock, card.maxPerOrder);
  const isOut = Boolean(card.unavailable || card.stock <= 0);

  return (
    <div className={`flex items-center gap-2.5 rounded-xl border border-line bg-white p-2.5 shadow-xs ${isOut ? "opacity-75" : ""}`}>
      <ProductVisual name={card.name} emoji={card.emoji} size="sm" dimmed={isOut} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-ink">{card.name}</p>
        <p className="text-[11px] text-ink-muted">
          {card.unit} · <b className="tabular-nums text-deep">{rupees(card.price)}</b>
          {card.priceChanged && card.snapshotPrice != null && (
            <span className="ml-1.5 text-[10px] text-sun-700">(was {rupees(card.snapshotPrice)})</span>
          )}
        </p>
        {card.reason && <p className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">{card.reason}</p>}
      </div>
      {isOut ? (
        <Badge tone="neutral" className="shrink-0">
          Unavailable
        </Badge>
      ) : qty === 0 ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 shrink-0 px-3 text-[11px]"
          onClick={() => setQty(card, 1)}
          aria-label={`Add ${card.name} to cart`}
        >
          Add
        </Button>
      ) : (
        <div className="flex h-8 shrink-0 items-center rounded-lg bg-forest px-0.5 text-[11px] font-extrabold text-white">
          <button
            type="button"
            className="flex h-full items-center rounded-md px-2 transition hover:bg-white/15"
            onClick={() => setQty(card, qty - 1)}
            aria-label={`Remove one ${card.name}`}
          >
            <Icon name="minus" className="h-3 w-3" />
          </button>
          <span className="min-w-3.5 text-center tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            className="flex h-full items-center rounded-md px-2 transition hover:bg-white/15 disabled:opacity-40"
            disabled={qty >= limit}
            onClick={() => setQty(card, qty + 1)}
            aria-label={`Add one ${card.name}`}
          >
            <Icon name="plus" className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}

export const DEFAULT_SUGGESTIONS = [
  "What can I buy within my remaining budget?",
  "Suggest cheaper alternatives to my usual products.",
  "Which products match my goals?",
  "What should I restock?",
  "Help me plan my next shopping basket.",
];

export function ShoppingAssistant() {
  const { aiEnabled, panel, openPanel, location, pendingPrompt, setPendingPrompt } = useApp();
  const cart = useCart();
  const router = useRouter();

  async function send(history: { role: "user" | "assistant"; content: string }[]): Promise<ChatResponse> {
    if (!location?.storeId) {
      openPanel("location");
      throw new Error("Please choose your delivery location first so I can check live stock.");
    }

    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messages: history,
        cart: cart.items.map(({ variantId, qty }) => ({ variantId, qty })),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Assistant is temporarily unavailable.");
    await applyCart(data.cart as CartLine[]);
    if (data.uiActions?.some((a: { type: string }) => a.type === "open_checkout")) {
      openPanel(null);
      router.push("/checkout");
    }
    return {
      reply: data.reply as string,
      products: Array.isArray(data.products) ? (data.products as ProductCard[]) : undefined,
      toolsUsed: Array.isArray(data.toolsUsed) ? (data.toolsUsed as string[]) : undefined,
      toolExecutions: Array.isArray(data.toolExecutions) ? data.toolExecutions : undefined,
      mode: data.mode,
    };
  }

  async function applyCart(lines: CartLine[]) {
    const res = await fetch("/api/cart/price", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines, tip: cart.tip, donate: cart.donate }),
    });
    if (!res.ok) return cart.replaceLines(lines);
    const priced = await res.json();
    const known = new Map<number, { name: string; price: number; emoji: string; unit: string }>(
      priced.bill.lines.map((l: { variantId: number; name: string; unitPrice: number; emoji: string; unit: string }) => [
        l.variantId,
        { name: l.name, price: l.unitPrice, emoji: l.emoji, unit: l.unit },
      ]),
    );
    cart.replaceLines(lines, known);
  }

  return (
    <>
      {panel !== "chat" && (
        <button
          type="button"
          onClick={() => openPanel("chat")}
          className="fixed bottom-5 right-5 z-40 hidden h-12 items-center gap-2 rounded-full border border-lavender-200 bg-lavender px-5 text-[14px] font-extrabold text-ink shadow-[var(--shadow-floating)] transition duration-[var(--duration-fast)] hover:brightness-95 active:scale-[0.97] md:flex"
          aria-label={`Ask ${APP_NAME} AI`}
        >
          <Icon name="sparkles" className="h-4 w-4" />
          <span>Ask {APP_NAME} AI</span>
        </button>
      )}
      <Sheet
        open={panel === "chat"}
        onClose={() => openPanel(null)}
        title={`${APP_NAME} AI Assistant`}
        subtitle={aiEnabled ? "Goal & budget-aware shopping companion" : "Deterministic catalog fallback (no API key)"}
        footer={
          <Link
            href="/assistant"
            onClick={() => openPanel(null)}
            className={buttonClassName("ai", "md", "w-full")}
          >
            <Icon name="sparkles" className="h-4 w-4" />
            Open full assistant workspace
          </Link>
        }
      >
        <ChatBox
          intro="Hey! I'm your Zuno shopping assistant. I can help you plan groceries, discover products, stay within your budget and make smarter everyday shopping decisions."
          suggestions={DEFAULT_SUGGESTIONS}
          initialPrompt={pendingPrompt}
          onInitialPromptConsumed={() => setPendingPrompt(null)}
          send={send}
        />
      </Sheet>
    </>
  );
}
