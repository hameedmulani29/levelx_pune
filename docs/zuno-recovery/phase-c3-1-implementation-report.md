# Phase C3.1 — Implementation Report: Persistent AI Conversations & Context Memory

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Database:** SQLite (`better-sqlite3` + Drizzle ORM) — **non-destructive additive columns only**.

## 1. Summary of Changes

Phase C3.1 fixes the lost product-card/tool-metadata issue and upgrades Zuno's single hardcoded chat (`user-${user.id}`) into full multi-conversation persistence with bounded context memory, live catalog revalidation, and ownership-enforced CRUD APIs.

### Key Capabilities Delivered

1. **Additive, non-destructive schema extension** ([schema.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/db/schema.ts), [db/index.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/db/index.ts))
   - Added nullable `last_message_at TEXT` to `ai_conversations`.
   - Added nullable `metadata TEXT` (Zod-validated JSON) to `ai_messages`.
   - Applied via idempotent `PRAGMA table_info` + `ALTER TABLE` guards so existing rows in `data/zuno.db` are preserved untouched.

2. **Conversation Repository & Bounded Context Manager** ([conversations.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/ai/conversations.ts))
   - Strict Zod schemas: `ProductSnapshotSchema`, `ToolExecutionSchema`, `MessageMetadataSchema`.
   - `sanitizeProductSnapshots()` validates every persisted `productId`/`variantId` against the real SQLite catalog in a single batched query (rejects fabricated IDs).
   - `rehydrateSnapshots()` revalidates historical product cards against live store inventory in a single batched query (zero N+1): sets current `price`, `stock`, `priceChanged`, `unavailable`, while keeping `snapshotPrice` strictly for display comparison.
   - `listConversations(userId)` — ordered by `COALESCE(last_message_at, updated_at) DESC`.
   - `createConversation(userId, title?)`, `getConversationWithMessages(userId, conversationId, opts)`, `renameConversation(userId, conversationId, title)`, `deleteConversation(userId, conversationId)` — all enforce `user_id = session.userId`.
   - `buildBoundedContext(userId, conversationId, maxMessages = 12)` — bounded sliding window returning recent turns + distinct `priorProducts` snapshots from recent assistant messages.
   - `appendTurnTransaction()` — atomic SQLite transaction inserting user + assistant messages, metadata, title generation on first message, and timestamp updates.

3. **Conversation API Routes**
   - `GET` & `POST /api/ai/conversations` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/ai/conversations/route.ts))
   - `GET`, `PATCH`, `DELETE /api/ai/conversations/[id]` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/ai/conversations/[id]/route.ts))
   - Extended `GET` & `DELETE /api/ai/history` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/ai/history/route.ts)) for backward compatibility with live-revalidated messages and conversation list.
   - Extended `POST /api/ai/chat` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/ai/chat/route.ts)) to accept optional `conversationId`, enforce ownership (`404 conversation_not_found`), and return `conversationId`, `title`, `mode`, `products`, `toolsUsed`, and `toolExecutions`.

4. **Agent Context Memory & Fallback** ([shopping-agent.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/ai/shopping-agent.ts))
   - Records structured `toolExecutions` (`{ name, status, summary, at }`), including error entries when falling back from LLM failure.
   - Resolves follow-up comparison questions (e.g. *"Which one is cheaper?"*) against `priorProducts` revalidated live against SQLite inventory — never trusting stale historical prices.
   - Current budgets, goals, stock, and prices always come directly from SQLite.
   - Accurately returns `mode: "llm" | "deterministic_fallback"`.

5. **Conversation History UI** ([chat.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/chat.tsx), [assistant/page.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/assistant/page.tsx))
   - Desktop conversation sidebar + mobile Sheet drawer (`History (N)`).
   - New conversation button, active indicator, inline rename, and inline delete confirmation.
   - Reconstructs persisted product cards with live price vs. `(was ₹X)` snapshot indicator and `Unavailable` state when out of stock.
   - Displays structured tool execution chips (`✓` ok / `!` error), timestamps, and `Deterministic` fallback badge.

## 2. Files Created / Modified

### New Files
- `src/lib/ai/conversations.ts`
- `src/lib/ai/conversations.test.ts`
- `src/app/api/ai/conversations/route.ts`
- `src/app/api/ai/conversations/[id]/route.ts`
- `docs/zuno-recovery/phase-c3-1-preflight-audit.md`
- `docs/zuno-recovery/phase-c3-1-implementation-report.md`
- `docs/zuno-recovery/phase-c3-1-test-report.md`
- `docs/zuno-recovery/phase-c3-1-remaining-risks.md`

### Modified Files
- `src/lib/db/schema.ts`
- `src/lib/db/index.ts`
- `src/app/api/ai/history/route.ts`
- `src/app/api/ai/chat/route.ts`
- `src/lib/ai/shopping-agent.ts`
- `src/components/chat.tsx`
- `src/app/assistant/page.tsx`
