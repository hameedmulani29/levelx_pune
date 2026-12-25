import { getSqlite } from "../src/lib/db";
import { seedCatalogue } from "../src/lib/db/seed-core";
import { aiEnabled, AI_MODEL } from "../src/lib/ai/model";

const sqlite = getSqlite();
seedCatalogue(sqlite, { resetCatalogue: false });

const tables = [
  "stores",
  "categories",
  "products",
  "variants",
  "inventory",
  "pricing_rules",
  "riders",
  "users",
  "sessions",
  "addresses",
  "orders",
  "order_lines",
  "order_events",
  "support_tickets",
  "user_goals",
  "user_preferences",
  "budgets",
  "purchase_history",
  "restock_items",
  "ai_conversations",
  "ai_messages",
  "in_app_notifications",
];

console.log("Checking Zuno SQLite setup...");
for (const t of tables) {
  const row = sqlite.prepare(`SELECT COUNT(*) as c FROM ${t}`).get() as { c: number };
  console.log(`  ✓ ${t}: ${row.c} row(s)`);
}

const ftsCount = (sqlite.prepare(`SELECT COUNT(*) as c FROM products_fts`).get() as { c: number }).c;
console.log(`  ✓ products_fts (FTS5): ${ftsCount} indexed row(s)`);
console.log(aiEnabled() ? `  ✓ AI enabled (${AI_MODEL})` : "  • AI key not set (deterministic fallback active)");
console.log("✓ SQLite setup looks good!");
