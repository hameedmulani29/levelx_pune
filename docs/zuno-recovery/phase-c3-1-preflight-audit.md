# Phase C3.1 — Preflight Audit: Persistent AI Conversations & Context Memory

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (Phase A, Phase B, Phase C1, and Phase C2 changes preserved intact)

## 1. Existing Architecture Inspected

| Layer | File | Current State |
|---|---|---|
| Schema | `src/lib/db/schema.ts` + `src/lib/db/index.ts` | `ai_conversations` (`id`, `user_id`, `title`, `created_at`, `updated_at`) and `ai_messages` (`id`, `conversation_id`, `role`, `content`, `created_at`). |
| History API | `src/app/api/ai/history/route.ts` | Single hardcoded conversation `user-${user.id}` (`GET` & `DELETE` only). No multi-conversation list, create, rename, or single-conversation delete. |
| Chat API | `src/app/api/ai/chat/route.ts` | Accepts `messages` & `cart`; does **not** accept or return `conversationId`. |
| Shopping Agent | `src/lib/ai/shopping-agent.ts` | Persists plain text only via `saveConversationMessage()` to hardcoded `user-${user.id}`. **Loses `products` and `toolsUsed` completely on reload.** |
| Assistant UI | `src/components/chat.tsx` + `src/app/assistant/page.tsx` | No conversation sidebar/drawer, no rename/switch, no delete confirmation, no historical-price badge vs. live price, no `conversationId` tracking. |

## 2. Verified Defects & Gaps

1. **Product cards and `toolsUsed` are lost on reload:** Confirmed. `ai_messages` has no `metadata` column and `GET /api/ai/history` only returns `{ id, role, content, createdAt }`.
2. **Only one hardcoded conversation per user:** `user-${user.id}` prevents creating new conversations, switching between past threads, renaming, or deleting individual conversations.
3. **No live catalog revalidation for historical products:** Without persisting structured `productId` / `variantId` references and revalidating against live `inventory` on read, historical prices could appear current or out-of-stock items could look purchasable.
4. **No follow-up reference memory in deterministic fallback:** `runDeterministicAssistant()` only inspects the last user message. Follow-ups like *"Which one is cheaper?"* cannot resolve previously recommended products from the conversation.
5. **No conversation title generation or `last_message_at` tracking.**
6. **No delete confirmation UI or mobile history drawer on `/assistant`.**

## 3. Minimal Safe Implementation Plan

1. **Additive, idempotent SQLite schema extension** (`src/lib/db/schema.ts` & `src/lib/db/index.ts`):
   - Add nullable `last_message_at TEXT` to `ai_conversations` (via `PRAGMA table_info` check + `ALTER TABLE`, preserving all existing rows).
   - Add nullable `metadata TEXT` to `ai_messages` (Zod-validated JSON storing `products`, `tools`, `mode`, `error`).
2. **Create `src/lib/ai/conversations.ts`** (server-only repository & context manager):
   - Zod schemas for `MessageMetadata`, `ProductSnapshot`, `ToolExecutionRecord`.
   - `listConversations(userId)` — ordered by `last_message_at DESC`.
   - `createConversation(userId, title?)` — UUID id, authenticated owner.
   - `getConversationWithMessages(userId, conversationId, storeId?)` — enforces strict ownership, orders messages chronologically (`id ASC`), validates metadata safely, and **revalidates product cards against live store inventory** (attaching `currentPrice`, `currentStock`, `available`, `priceChanged`, while preserving `snapshotPrice`).
   - `renameConversation(userId, conversationId, title)` — ownership check.
   - `deleteConversation(userId, conversationId)` — transactional ownership check + cascade message delete.
   - `appendTurnTransaction(params)` — atomic insert of user + assistant messages, metadata, title generation on first message, and timestamp updates.
   - `buildBoundedContext(userId, conversationId, maxMessages = 12)` — bounded recent window with structured previous product references for follow-up questions.
3. **API Routes:**
   - Extend `GET /api/ai/history` (list conversations OR load specific `?conversationId=...` with live revalidation) and `DELETE /api/ai/history` (supports `?conversationId=...` or default active).
   - Add `POST /api/ai/conversations` (create) and `GET/PATCH/DELETE /api/ai/conversations/[id]` (load / rename / delete) — all authenticated, ownership-checked, Zod-validated, rate-limited.
   - Extend `POST /api/ai/chat` to accept optional `conversationId`, persist structured product & tool metadata atomically, use bounded context, and return `conversationId`, `mode` (`"llm" | "deterministic_fallback"`), `products`, and `toolExecutions`.
4. **Update `src/lib/ai/shopping-agent.ts`:**
   - Track structured `toolExecutions` (`{ name, status, summary, at }`).
   - Support bounded context follow-ups (e.g. *"Which one is cheaper?"*) using previously recommended products passed via `priorProducts` while ALWAYS revalidating live stock/prices and financial figures from SQLite.
   - Return `mode: "llm" | "deterministic_fallback"` accurately.
5. **Upgrade UI (`src/components/chat.tsx` & `src/app/assistant/page.tsx`):**
   - Desktop conversation history sidebar + mobile compact sheet/drawer.
   - New conversation button, active indicator, inline rename, and delete confirmation dialog.
   - Reconstruct product cards with clear historical vs. current live price indicator and out-of-stock safety.
   - Render structured tool execution chips and fallback mode badge accurately.

## 4. Safety & Data Integrity Guarantees

- Existing `data/zuno.db` rows are **never deleted or overwritten**; `ALTER TABLE` adds nullable columns only if missing.
- Ownership checks (`user_id = session.userId`) are enforced on every read, rename, append, and delete.
- Historical prices are strictly labeled as display snapshots and never sent to cart/checkout; cart pricing always uses `/api/cart/price`.
- Phase A/B/C1/C2 protections remain untouched.
