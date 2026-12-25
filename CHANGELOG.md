# Changelog

## [0.3.0] — Phase 2 Repository Cleanup & Documentation Consolidation
### Removed
- Removed obsolete `docs2/` pre-migration audit snapshots and superseded `docs/DATABASE.md` and `docs/SETUP.md`.
- Removed legacy `supabase/` migration folder (application runs fully on SQLite).
- Removed unused default Create Next App assets (`public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`).
- Removed unused `dotenv` devDependency, obsolete `db:seed:fast` script, and stale `allowScripts` entries (`onnxruntime-node@1.30.0`, `sharp@0.35.5`, `protobufjs@7.6.6`). Kept `sharp@0.34.5` (used by `next@15.5.4`).
- Removed unused Supabase variables from local `.env.local` (no secrets exposed).

### Added
- `drizzle.config.ts` and `.github/workflows/ci.yml` (`typecheck`, `lint`, `test`, `build`).
- Consolidated SaaS documentation under `docs/` covering product requirements, architecture, database schema, API, AI system, design system, environment setup, security, testing, and deployment.

## [0.2.0] — SQLite Migration & Zuno Goal-Based Experience
### Added
- Complete SQLite (`better-sqlite3`) + Drizzle ORM + FTS5 schema (22 relational tables + `products_fts`).
- Secure password authentication (`crypto.scryptSync` + SHA-256 hashed HttpOnly cookie sessions).
- Goal-based onboarding (`/onboarding`), budget tracker (`/budget`), and smart replenishment reminders (`/restock`).
- Deterministic SQLite-grounded fallback for the AI shopping assistant when `ANTHROPIC_API_KEY` is absent.
- Atomic SQLite checkout/cancellation transactions and `/api/auth/*`, `/api/goals`, `/api/budget`, `/api/replenishment` routes.
- Centralized design tokens (`src/app/globals.css`) and shared UI primitives (`src/components/ui.tsx`).
- Updated `.gitignore` to exclude `/data/`, `*.db`, `*.db-wal`, and `*.db-shm`.

### Removed
- Uninstalled `@supabase/ssr`, `@supabase/supabase-js`, and `@huggingface/transformers`.
- Removed `src/lib/supabase/` and `src/lib/embeddings.ts`.

## [0.1.0] — Initial Quick-Commerce Prototype
- Initial Next.js 15 storefront, cart pricing engine, order simulation, and LangChain/LangGraph agents.
