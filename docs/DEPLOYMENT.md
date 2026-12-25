# Deployment

## Persistence Warning
This application uses **SQLite (`better-sqlite3`)** stored on the local filesystem (`DATABASE_PATH`, default `./data/zuno.db`).

Do **not** deploy to ephemeral serverless filesystems (e.g., Vercel Serverless or Netlify Functions) without migrating the Drizzle schema to a remote SQLite service such as Turso/LibSQL — local file writes will be lost on cold starts and redeployments.

## Recommended Persistent Hosting
- Railway, Fly.io, Render (with persistent Disk), or a VPS running Docker/systemd.
- Mount a persistent volume (e.g., `/data`) and set `DATABASE_PATH=/data/zuno.db`.

## Build & Start
```bash
npm ci
npm run build
npm run db:seed   # idempotent; skips if stores already exist
npm run start
```

## Backups
- Periodically back up the SQLite database using the online backup API (`sqlite3 /data/zuno.db ".backup '/backups/zuno-$(date +%F).db'"`) rather than copying raw WAL files mid-write.

## Deployment Checklist
- [ ] Persistent volume mounted & `DATABASE_PATH` configured
- [ ] HTTPS enabled with `NODE_ENV=production`
- [ ] Optional `ANTHROPIC_API_KEY` set server-side (app works without it via deterministic fallback)
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` passing in CI (`.github/workflows/ci.yml`)
- [ ] Scheduled SQLite backup job configured
