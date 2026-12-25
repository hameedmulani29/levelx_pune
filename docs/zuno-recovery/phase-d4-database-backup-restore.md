# Phase D4 — SQLite Persistence, Backup & Restore

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  

## 1. Verified SQLite Runtime Configuration

Tested on an isolated scratch copy (`scratch/zuno-backup-test.db`) using `better-sqlite3`:

- `PRAGMA integrity_check`: **`ok`**
- `PRAGMA journal_mode`: **`wal`**
- `PRAGMA foreign_keys`: **`1`** (enforced)
- Online `better-sqlite3` `.backup()` check: **`ok`** (`BACKUP_OK`)

> **Important:** Do NOT copy a live WAL-mode SQLite file using a plain `cp` while the server is writing — you can capture a torn snapshot missing `-wal` frames. Always use SQLite's online backup API.

## 2. WAL-Safe Backup Procedure

### Option A — Node.js + `better-sqlite3` (works anywhere Zuno runs)

```bash
node -e '
const Database = require("better-sqlite3");
const src = process.env.DATABASE_PATH || "./data/zuno.db";
const dst = process.argv[1];
const db = new Database(src, { readonly: true });
db.backup(dst).then(() => { db.close(); console.log("BACKUP_OK", dst); });
' /backups/zuno-$(date +%F-%H%M%S).db
```

### Option B — `sqlite3` CLI (if installed on the host)

```bash
sqlite3 /data/zuno.db ".backup '/backups/zuno-$(date +%F-%H%M%S).db'"
```

Verify every backup before rotating old ones:

```bash
node -e '
const Database = require("better-sqlite3");
const db = new Database(process.argv[1], { readonly: true });
console.log(db.pragma("integrity_check"));
db.close();
' /backups/zuno-latest.db
```

Expected output: `[ { integrity_check: 'ok' } ]`.

## 3. Safe Restore Procedure

1. **Stop** the single running Zuno Node.js process so no writer holds the DB lock.
2. **Preserve** the current database (move aside, never immediately delete):
   ```bash
   mv /data/zuno.db /data/zuno.db.pre-restore
   mv /data/zuno.db-wal /data/zuno.db-wal.pre-restore 2>/dev/null || true
   mv /data/zuno.db-shm /data/zuno.db-shm.pre-restore 2>/dev/null || true
   ```
3. **Copy** the verified backup file into `/data/zuno.db` and ensure correct file ownership/permissions (`chmod 640`).
4. **Run integrity check** (`PRAGMA integrity_check` → `ok`).
5. **Start** the Zuno Node.js process and probe `GET /api/health` (`200`, `database.ok === true`).

## 4. Safe Demo Reset (Isolated Staging Only)

- Never reset the original local development database (`data/zuno.db`).
- On an isolated staging volume, stop the process, replace `DATABASE_PATH` with a freshly seeded fictional demo copy, verify `integrity_check`, and restart.
