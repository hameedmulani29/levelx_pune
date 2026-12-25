# Phase D4 — Environment Reference

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  

Only environment variables actually referenced by the application codebase are listed below. Updated template: [`.env.example`](../../.env.example).

| Variable | Required in Staging/Prod | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | Yes | `development` | Enables production cookie flags and Next.js production mode. |
| `DATABASE_PATH` | Yes (recommended) | `./data/zuno.db` | Filesystem path to the persistent SQLite database file (and its `-wal`/`-shm` sidecars). |
| `APP_ORIGIN` | **Yes** | `http://localhost:3000` (dev) | Exact public origin used by CSRF/Origin validation (e.g. `https://staging.zuno.example.com`). |
| `ALLOWED_ORIGINS` | No | empty | Comma-separated extra origins allowed by CSRF/Origin validation. |
| `NEXT_PUBLIC_APP_URL` | No | empty | Optional public base URL; also added to Origin allowlist when set. |
| `INTERNAL_API_TOKEN` | No | unset | Optional shared secret allowing trusted server-to-server requests to bypass browser Origin check. |
| `ANTHROPIC_API_KEY` | No | unset | Enables Claude-powered LangGraph shopping/support agents. When omitted, deterministic SQLite-grounded fallback runs automatically. |
| `AI_MODEL` | No | repo default | Overrides the Anthropic model identifier when `ANTHROPIC_API_KEY` is configured. |
| `ORDER_SIM_SECONDS` | No | `30` | Seconds per simulated delivery stage on the order tracking screen. |

## AI Behavior Without `ANTHROPIC_API_KEY`

- `GET /api/health` reports: `{ "enabled": false, "mode": "deterministic_fallback" }`.
- Shopping assistant (`POST /api/ai/chat`) serves real SQLite catalog search, budget Q&A, restock Q&A, recommendation feedback actions, and persistent conversation history with zero external LLM calls.
- No fake API key or mocked LLM output is injected.

## Secret Handling Rules

- **Never commit `.env.local`**, `.env.production`, or real tokens to Git.
- Store secrets only in the hosting platform's encrypted environment settings.
- Rotate `INTERNAL_API_TOKEN` and `ANTHROPIC_API_KEY` immediately if exposed.
