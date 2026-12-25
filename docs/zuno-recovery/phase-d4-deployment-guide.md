# Phase D4 — Deployment Guide

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  

## 1. Why Single-Process Persistent Hosting Is Required

Zuno stores all state in **SQLite (`better-sqlite3`, WAL mode, FTS5)** and enforces rate limits using an **in-memory per-process limiter**.

Because of these two architectural properties:
- **Do NOT deploy** to ephemeral serverless platforms (e.g., standard Vercel Serverless Functions, AWS Lambda without EFS) — SQLite writes will be lost on cold starts and concurrent instances will diverge.
- **Deploy as a single long-running Node.js process** attached to a **persistent writable volume**.

## 2. Recommended Staging Hosting Options

Any single-instance container/VM host with persistent disk works cleanly (no accounts or purchases were made during Phase D4):

- **Railway** — 1 service + attached persistent volume mounted at `/data` (`DATABASE_PATH=/data/zuno.db`).
- **Render** — 1 Web Service + persistent disk mounted at `/data` (disable autoscaling beyond 1 instance).
- **Fly.io** — 1 Machine (`min=1, max=1`) + persistent volume mounted at `/data`.
- **Linux VPS (Docker or systemd + Caddy/Nginx TLS)** — direct volume mount, simplest backups.

## 3. Required Runtime & Build Commands

- **Node.js:** v20+ LTS (verified on Node v26 in local environment).
- **Install:** `npm ci`
- **Build:** `npm run build` (requires outbound access to `fonts.googleapis.com` for `next/font/google` `Manrope` during build)
- **Start:** `npm run start -- -p 3000` (or platform `$PORT`)
- **Health check endpoint:** `GET /api/health` (expects HTTP `200` with `{ ok: true, status: "healthy" }`).

## 4. Minimum Staging Environment

```env
NODE_ENV=production
DATABASE_PATH=/data/zuno.db
APP_ORIGIN=https://staging.zuno.example.com
ORDER_SIM_SECONDS=30
# Optional: omit for deterministic SQLite-grounded fallback
# ANTHROPIC_API_KEY=
```

See [phase-d4-environment-reference.md](./phase-d4-environment-reference.md) for the complete variable list.

## 5. First-Time Staging Checklist

1. Attach persistent volume at `/data` and confirm write permissions for the Node process user.
2. Copy or seed a fresh demo SQLite database at `DATABASE_PATH` (never use real customer data).
3. Verify `GET /api/health` returns `200` with `database.ok === true` and expected `stores`/`products` counts.
4. Set `APP_ORIGIN` to the exact HTTPS staging origin so CSRF/Origin validation passes for browser logins, checkout, and feedback mutations.
5. Verify automated daily WAL-safe backups per [phase-d4-database-backup-restore.md](./phase-d4-database-backup-restore.md).
6. Keep replica count strictly at **1** while SQLite and the in-memory rate limiter are in use.
