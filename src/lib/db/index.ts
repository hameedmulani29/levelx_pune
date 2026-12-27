import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type AppDatabase = BetterSQLite3Database<typeof schema>;

let cachedSqlite: Database.Database | null = null;
let cachedDb: AppDatabase | null = null;

export function resolveDatabasePath(): string {
  if (process.env.DATABASE_PATH?.trim()) {
    return path.resolve(process.env.DATABASE_PATH.trim());
  }
  return path.resolve(process.cwd(), "data", "zuno.db");
}

/**
 * Idempotent SQLite DDL initialization (safe to call on cold start and tests).
 * Includes FTS5 virtual table `products_fts` synced by triggers for fast full-text search.
 */
export function applySchema(sqlite: Database.Database) {
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('express','longtail','night','pharmacy')),
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      radius_m INTEGER NOT NULL DEFAULT 3500,
      prep_minutes INTEGER NOT NULL DEFAULT 4,
      stress_level INTEGER NOT NULL DEFAULT 0,
      is_disrupted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      emoji TEXT NOT NULL DEFAULT '🛒',
      sort INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      description TEXT NOT NULL DEFAULT '',
      attributes TEXT NOT NULL DEFAULT '{}',
      emoji TEXT NOT NULL DEFAULT '🛒',
      tags TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS products_cat_idx ON products(category_id);
    CREATE INDEX IF NOT EXISTS products_name_idx ON products(name);

    CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
      name,
      brand,
      description,
      tags,
      content='products',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS products_ai AFTER INSERT ON products BEGIN
      INSERT INTO products_fts(rowid, name, brand, description, tags)
      VALUES (new.id, new.name, new.brand, new.description, new.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS products_ad AFTER DELETE ON products BEGIN
      INSERT INTO products_fts(products_fts, rowid, name, brand, description, tags)
      VALUES('delete', old.id, old.name, old.brand, old.description, old.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS products_au AFTER UPDATE ON products BEGIN
      INSERT INTO products_fts(products_fts, rowid, name, brand, description, tags)
      VALUES('delete', old.id, old.name, old.brand, old.description, old.tags);
      INSERT INTO products_fts(rowid, name, brand, description, tags)
      VALUES (new.id, new.name, new.brand, new.description, new.tags);
    END;

    CREATE TABLE IF NOT EXISTS variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      unit_label TEXT NOT NULL,
      mrp REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS variants_product_idx ON variants(product_id);

    CREATE TABLE IF NOT EXISTS inventory (
      store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      variant_id INTEGER NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
      price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      max_per_order INTEGER NOT NULL DEFAULT 6,
      PRIMARY KEY (store_id, variant_id)
    );
    CREATE INDEX IF NOT EXISTS inventory_variant_idx ON inventory(variant_id);

    CREATE TABLE IF NOT EXISTS pricing_rules (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      rules TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS riders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.7
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT,
      phone TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Home',
      line1 TEXT NOT NULL,
      area TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS addresses_user_idx ON addresses(user_id);

    CREATE TABLE IF NOT EXISTS payment_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      store_id INTEGER NOT NULL REFERENCES stores(id),
      address_id INTEGER NOT NULL REFERENCES addresses(id),
      lines TEXT NOT NULL,
      bill TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','expired','failed')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      store_id INTEGER NOT NULL REFERENCES stores(id),
      address_snapshot TEXT NOT NULL,
      bill TEXT NOT NULL,
      payment_mode TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'placed',
      rider_id INTEGER REFERENCES riders(id),
      eta_minutes INTEGER NOT NULL,
      placed_at TEXT NOT NULL,
      delivered_at TEXT
    );
    CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id, placed_at DESC);

    CREATE TABLE IF NOT EXISTS order_lines (
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      variant_id INTEGER NOT NULL REFERENCES variants(id),
      name TEXT NOT NULL,
      unit_label TEXT NOT NULL,
      emoji TEXT NOT NULL,
      qty INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      mrp REAL NOT NULL,
      PRIMARY KEY (order_id, variant_id)
    );

    CREATE TABLE IF NOT EXISTS order_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      at TEXT NOT NULL,
      note TEXT
    );
    CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events(order_id, at);

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      issue_type TEXT NOT NULL,
      details TEXT NOT NULL,
      proposed_refund REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','auto_approved','needs_review','closed')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      goal_id TEXT NOT NULL,
      custom_label TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS user_goals_user_idx ON user_goals(user_id);

    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      diet TEXT NOT NULL DEFAULT 'none' CHECK (diet IN ('none','veg','vegan','non_veg')),
      allergies TEXT NOT NULL DEFAULT '[]',
      preferred_categories TEXT NOT NULL DEFAULT '[]',
      shopping_frequency TEXT NOT NULL DEFAULT 'weekly' CHECK (shopping_frequency IN ('daily','weekly','biweekly','monthly')),
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      timezone TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      period TEXT NOT NULL DEFAULT 'monthly' CHECK (period IN ('weekly','monthly')),
      amount REAL NOT NULL DEFAULT 2500,
      savings_target REAL NOT NULL DEFAULT 0,
      category_budgets TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      variant_id INTEGER NOT NULL REFERENCES variants(id),
      category_id INTEGER NOT NULL REFERENCES categories(id),
      name TEXT NOT NULL,
      unit_label TEXT NOT NULL,
      qty INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      purchased_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS purchase_history_user_idx ON purchase_history(user_id, purchased_at DESC);
    CREATE INDEX IF NOT EXISTS purchase_history_prod_idx ON purchase_history(user_id, product_id);

    CREATE TABLE IF NOT EXISTS restock_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      variant_id INTEGER NOT NULL REFERENCES variants(id),
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '🛒',
      unit_label TEXT NOT NULL,
      estimated_days INTEGER NOT NULL,
      user_override_days INTEGER,
      estimate_source TEXT NOT NULL DEFAULT 'initial_estimate' CHECK (estimate_source IN ('initial_estimate','history','user')),
      last_purchased_at TEXT NOT NULL,
      next_restock_at TEXT NOT NULL,
      snoozed_until TEXT,
      dismissed INTEGER NOT NULL DEFAULT 0,
      disabled INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS restock_user_idx ON restock_items(user_id, next_restock_at);

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT 'Shopping chat',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_message_at TEXT
    );
    CREATE INDEX IF NOT EXISTS ai_conv_user_idx ON ai_conversations(user_id);

    CREATE TABLE IF NOT EXISTS ai_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user','assistant')),
      content TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ai_msg_conv_idx ON ai_messages(conversation_id);

    CREATE TABLE IF NOT EXISTS in_app_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('restock','orders','budget','system')),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '{}',
      action_url TEXT,
      dedupe_key TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      read_at TEXT,
      dismissed INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS notif_user_idx ON in_app_notifications(user_id, read);

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      restock_enabled INTEGER NOT NULL DEFAULT 1,
      orders_enabled INTEGER NOT NULL DEFAULT 1,
      budget_enabled INTEGER NOT NULL DEFAULT 1,
      system_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recommendation_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL,
      variant_id INTEGER,
      feedback_type TEXT NOT NULL,
      reason TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rec_feedback_user_idx ON recommendation_feedback(user_id, active);
    CREATE UNIQUE INDEX IF NOT EXISTS rec_feedback_active_uidx
      ON recommendation_feedback(user_id, product_id)
      WHERE active = 1;
  `);

  // Non-destructive additive migrations for existing SQLite databases (Phase C3.1 & C3.3).
  const convCols = sqlite.prepare(`PRAGMA table_info(ai_conversations)`).all() as { name: string }[];
  if (!convCols.some((c) => c.name === "last_message_at")) {
    sqlite.exec(`ALTER TABLE ai_conversations ADD COLUMN last_message_at TEXT`);
  }
  const msgCols = sqlite.prepare(`PRAGMA table_info(ai_messages)`).all() as { name: string }[];
  if (!msgCols.some((c) => c.name === "metadata")) {
    sqlite.exec(`ALTER TABLE ai_messages ADD COLUMN metadata TEXT`);
  }
  const prefCols = sqlite.prepare(`PRAGMA table_info(user_preferences)`).all() as { name: string }[];
  if (!prefCols.some((c) => c.name === "timezone")) {
    sqlite.exec(`ALTER TABLE user_preferences ADD COLUMN timezone TEXT`);
  }
  const notifCols = sqlite.prepare(`PRAGMA table_info(in_app_notifications)`).all() as { name: string }[];
  const addNotifCol = (name: string, ddl: string) => {
    if (!notifCols.some((c) => c.name === name)) {
      sqlite.exec(`ALTER TABLE in_app_notifications ADD COLUMN ${name} ${ddl}`);
    }
  };
  addNotifCol("action_url", "TEXT");
  addNotifCol("dedupe_key", "TEXT");
  addNotifCol("read_at", "TEXT");
  addNotifCol("dismissed", "INTEGER NOT NULL DEFAULT 0");
  addNotifCol("expires_at", "TEXT");

  // Rebuild legacy in_app_notifications tables whose CHECK constraint rejects canonical
  // categories ('orders', 'system') or lacks the canonical CHECK constraint entirely.
  migrateInAppNotificationsSchema(sqlite);

  // Unique partial index guarantees DB-level idempotency for deduplicated notifications.
  sqlite.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS notif_dedupe_uidx
      ON in_app_notifications(dedupe_key)
      WHERE dedupe_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS notif_user_created_idx
      ON in_app_notifications(user_id, dismissed, created_at DESC);
    CREATE INDEX IF NOT EXISTS notif_user_type_idx
      ON in_app_notifications(user_id, type);
  `);
}

const CANONICAL_NOTIF_CHECK_RE = /CHECK\s*\(\s*type\s+IN\s*\(\s*'restock'\s*,\s*'orders'\s*,\s*'budget'\s*,\s*'system'\s*\)\s*\)/i;

/**
 * Safe, idempotent SQLite table rebuild for `in_app_notifications`.
 * - Preserves all IDs, ownership, timestamps, read/dismissed flags, and dedupe keys.
 * - Maps legacy 'order' -> 'orders' and 'goal' -> 'system' while recording the original
 *   value in `meta.legacyType` so no semantic information is lost.
 * - Runs inside an IMMEDIATE transaction with foreign_keys enabled; rolls back automatically
 *   on any SQL error or foreign-key check failure.
 */
export function migrateInAppNotificationsSchema(sqlite: Database.Database): { migrated: boolean } {
  const tableRow = sqlite
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'in_app_notifications'`)
    .get() as { sql: string } | undefined;

  if (!tableRow || CANONICAL_NOTIF_CHECK_RE.test(tableRow.sql)) {
    return { migrated: false };
  }

  const runMigration = sqlite.transaction(() => {
    const beforeCount = (
      sqlite.prepare(`SELECT COUNT(*) as c FROM in_app_notifications`).get() as { c: number }
    ).c;

    sqlite.exec(`
      CREATE TABLE in_app_notifications_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('restock','orders','budget','system')),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        meta TEXT NOT NULL DEFAULT '{}',
        action_url TEXT,
        dedupe_key TEXT,
        read INTEGER NOT NULL DEFAULT 0,
        read_at TEXT,
        dismissed INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT,
        created_at TEXT NOT NULL
      );

      INSERT INTO in_app_notifications_new
        (id, user_id, type, title, body, meta, action_url, dedupe_key, read, read_at, dismissed, expires_at, created_at)
      SELECT
        id,
        user_id,
        CASE
          WHEN type = 'order' THEN 'orders'
          WHEN type = 'goal' THEN 'system'
          WHEN type IN ('restock','orders','budget','system') THEN type
          ELSE 'system'
        END,
        title,
        body,
        CASE
          WHEN type IN ('restock','orders','budget','system') THEN COALESCE(meta, '{}')
          ELSE json_set(
            CASE WHEN json_valid(meta) AND json_type(meta) = 'object' THEN meta ELSE '{}' END,
            '$.legacyType',
            type
          )
        END,
        action_url,
        dedupe_key,
        read,
        read_at,
        dismissed,
        expires_at,
        created_at
      FROM in_app_notifications;
    `);

    const afterCount = (
      sqlite.prepare(`SELECT COUNT(*) as c FROM in_app_notifications_new`).get() as { c: number }
    ).c;
    if (afterCount !== beforeCount) {
      throw new Error(`in_app_notifications migration row count mismatch: before=${beforeCount}, after=${afterCount}`);
    }

    sqlite.exec(`
      DROP TABLE in_app_notifications;
      ALTER TABLE in_app_notifications_new RENAME TO in_app_notifications;
      CREATE INDEX IF NOT EXISTS notif_user_idx ON in_app_notifications(user_id, read);
      CREATE UNIQUE INDEX IF NOT EXISTS notif_dedupe_uidx
        ON in_app_notifications(dedupe_key)
        WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS notif_user_created_idx
        ON in_app_notifications(user_id, dismissed, created_at DESC);
      CREATE INDEX IF NOT EXISTS notif_user_type_idx
        ON in_app_notifications(user_id, type);
    `);

    const fkErrors = sqlite.pragma(`foreign_key_check(in_app_notifications)`) as unknown[];
    if (fkErrors.length > 0) {
      throw new Error(`in_app_notifications foreign key check failed after migration: ${JSON.stringify(fkErrors)}`);
    }
  });

  runMigration.immediate();
  return { migrated: true };
}

export function getSqlite(): Database.Database {
  if (cachedSqlite) return cachedSqlite;
  const dbPath = resolveDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath);
  applySchema(sqlite);
  cachedSqlite = sqlite;
  return sqlite;
}

export function getDb(): AppDatabase {
  if (cachedDb) return cachedDb;
  cachedDb = drizzle(getSqlite(), { schema });
  return cachedDb;
}

/** Swap active database handle (used by Vitest isolated in-memory tests). */
export function setTestDatabase(sqlite: Database.Database | null) {
  if (sqlite) {
    applySchema(sqlite);
    cachedSqlite = sqlite;
    cachedDb = drizzle(sqlite, { schema });
  } else {
    cachedSqlite = null;
    cachedDb = null;
  }
}

export { schema };
