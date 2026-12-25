# Environment Setup

Copy `.env.example` to `.env.local` for local development. Never commit `.env.local` or print secret values.

## Environment Variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_PATH` | No | `./data/zuno.db` | Path to persistent SQLite database file |
| `ANTHROPIC_API_KEY` | No | — | Enables Claude-powered LangGraph shopping & support agents; deterministic SQLite fallback runs when omitted |
| `AI_MODEL` | No | `claude-opus-5-5` | Anthropic model identifier override |
| `ORDER_SIM_SECONDS` | No | `30` | Seconds per simulated delivery stage on order tracking |

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run db:seed
npm run check:setup
npm run dev
```

## Production Notes
- Mount a **persistent disk/volume** and set `DATABASE_PATH` to a file on that volume (e.g., `/data/zuno.db`).
- Keep `ANTHROPIC_API_KEY` strictly server-side (never prefix with `NEXT_PUBLIC_`).
- Ensure `NODE_ENV=production` so session cookies set the `Secure` flag over HTTPS.
