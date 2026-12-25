# AI System

## Modules (`src/lib/ai/`)
- `model.ts` — Anthropic Claude configuration (`AI_MODEL` env, defaults to `claude-opus-5-5`, adaptive thinking, refusal detection).
- `chains.ts` — Single-step LangChain structured output chains (`parseShoppingQuery`, `pickSubstitutes`) using `method: "jsonSchema"`.
- `recipe.ts` — `planRecipe()` with Zod `RecipePlanSchema`, 45s timeout, input validation, and deterministic fallback templates (`paneer butter masala`, `dal tadka`, `poha`).
- `search.ts` — SQLite FTS5 search (`hybridSearch`), AI search wrapper, and substitute lookup.
- `graph.ts` — Shared LangGraph tool-calling loop.
- `shopping-agent.ts` — Goal- & budget-aware LangGraph shopping agent + deterministic fallback planner (`runDeterministicAssistant`).
- `support-agent.ts` — Order support agent with deterministic refund policy (`delivered`, `< 48h`, `<= min(100, itemsTotal)` → `auto_approved`).

## Grounding & Safety Rules
- **Catalog-grounded only:** Agents always retrieve real rows from SQLite before recommending products or prices. Opaque handles (`v<variantId>`) prevent hallucinated cart mutations.
- **No silent cart additions:** Recommendations are returned as interactive cards; users explicitly confirm before adding items.
- **No payment execution:** Checkout payment is always performed by the user in the UI.
- **Graceful fallback:** When `ANTHROPIC_API_KEY` is missing or an LLM call fails, `runShoppingAgent` seamlessly falls back to deterministic goal, budget, recipe, alternative, and FTS5 logic.
- **Rate limiting:** `/api/ai/chat` (30 req/min) and `/api/ai/support` (20 req/min) via `src/lib/rate-limit.ts`.
- **Conversation persistence:** Authenticated chat turns persist to `ai_conversations` and `ai_messages`. (Note: UI history reload endpoint is not wired yet.)

## Known Limitations
- Fallback recipe planner covers 3 built-in dishes without `ANTHROPIC_API_KEY`.
- AI replies return as JSON (no SSE streaming yet).
