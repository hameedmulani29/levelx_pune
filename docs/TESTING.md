# Testing

## Commands
- `npm run typecheck` — TypeScript strict check (`tsc --noEmit`)
- `npm run lint` — ESLint check (includes Next.js & `jsx-a11y` rules)
- `npm test` — Vitest unit & SQLite integration test suite
- `npm run check:setup` — Verify SQLite database tables, FTS5 index, and AI config
- `npm run build` — Full Next.js production build

## Existing Test Suites
- `src/lib/pricing.test.ts` — Pure bill/fee/cap/drop pricing rules (8 tests)
- `src/lib/orderSim.test.ts` — Elapsed-time delivery stage simulation (3 tests)
- `src/lib/ai/graph.test.ts` — LangGraph loop & tool-context passing (1 test)
- `src/lib/ai/recipe.test.ts` — Recipe schema, validation, and fallback templates (3 tests)
- `src/lib/zuno.test.ts` — In-memory SQLite integration tests for seeding, FTS5 search, `scrypt` password hashing, user isolation, goal/diet/allergy recommendations, budgets, and restock reminders (4 tests)

## Not Yet Automated
- Browser end-to-end tests (Playwright) covering login → onboarding → cart → checkout → order tracking → budget → restock.
