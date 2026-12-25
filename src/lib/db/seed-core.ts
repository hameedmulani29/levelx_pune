import type Database from "better-sqlite3";
import { CATALOG, RIDERS, STORES } from "../../../scripts/catalog-data";
import { APP_NAME } from "../config";
import { DEFAULT_RULES } from "../pricing";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

/**
 * Deterministic SQLite catalog seeder.
 * Safe to run on an empty database (or with `resetCatalogue = true` from scripts/seed.ts).
 * NEVER deletes users, sessions, orders, goals, or budgets unless explicitly requested.
 */
export function seedCatalogue(sqlite: Database.Database, opts: { resetCatalogue?: boolean } = {}) {
  const existingStores = (sqlite.prepare("SELECT COUNT(*) as c FROM stores").get() as { c: number }).c;
  if (existingStores > 0 && !opts.resetCatalogue) {
    return { skipped: true, stores: existingStores };
  }

  let seed = 42;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

  const tx = sqlite.transaction(() => {
    if (opts.resetCatalogue) {
      sqlite.exec(`
        DELETE FROM inventory;
        DELETE FROM restock_items;
        DELETE FROM purchase_history;
        DELETE FROM order_lines;
        DELETE FROM order_events;
        DELETE FROM support_tickets;
        DELETE FROM orders;
        DELETE FROM payment_sessions;
        DELETE FROM variants;
        DELETE FROM products;
        DELETE FROM categories;
        DELETE FROM stores;
        DELETE FROM riders;
      `);
    }

    const now = new Date().toISOString();
    const insertStore = sqlite.prepare(
      `INSERT INTO stores (name, type, lat, lng, radius_m, prep_minutes, stress_level, is_disrupted, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    );
    const storeRows: { id: number; type: string }[] = [];
    for (const s of STORES) {
      const displayName = s.name.replace(/^Tezly\b/, APP_NAME);
      const info = insertStore.run(displayName, s.type, s.lat, s.lng, s.radiusM, s.prep, s.stress, now);
      storeRows.push({ id: Number(info.lastInsertRowid), type: s.type });
    }

    sqlite
      .prepare(`INSERT INTO pricing_rules (id, rules) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET rules = excluded.rules`)
      .run(JSON.stringify(DEFAULT_RULES));

    const insertRider = sqlite.prepare(`INSERT INTO riders (name, rating) VALUES (?, ?)`);
    RIDERS.forEach((name, i) => insertRider.run(name, 4.5 + (i % 5) / 10));

    const insertCat = sqlite.prepare(
      `INSERT INTO categories (parent_id, name, slug, emoji, sort) VALUES (?, ?, ?, ?, ?)`,
    );
    const subIdByKey = new Map<string, number>();
    let sort = 0;
    for (const top of CATALOG) {
      const tInfo = insertCat.run(null, top.name, slugify(top.name), top.emoji, sort++);
      const topId = Number(tInfo.lastInsertRowid);
      top.subs.forEach((sub, idx) => {
        const sInfo = insertCat.run(topId, sub.name, slugify(`${top.name}-${sub.name}`), sub.emoji, idx);
        subIdByKey.set(`${top.name}/${sub.name}`, Number(sInfo.lastInsertRowid));
      });
    }

    const insertProduct = sqlite.prepare(
      `INSERT INTO products (name, brand, category_id, description, attributes, emoji, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertVariant = sqlite.prepare(`INSERT INTO variants (product_id, unit_label, mrp) VALUES (?, ?, ?)`);
    const insertInv = sqlite.prepare(
      `INSERT INTO inventory (store_id, variant_id, price, stock, max_per_order) VALUES (?, ?, ?, ?, ?)`,
    );

    const variants: { id: number; mrp: number }[] = [];
    let productCount = 0;

    for (const top of CATALOG) {
      for (const sub of top.subs) {
        const catId = subIdByKey.get(`${top.name}/${sub.name}`)!;
        for (const line of sub.items) {
          const [name, brand, unitsRaw, tagsRaw] = line.split("|").map((x) => x.trim());
          const units = unitsRaw.split(",").map((u) => {
            const [unit, mrp] = u.split(":").map((x) => x.trim());
            return { unit, mrp: Number(mrp) };
          });
          const shelfLife = /Vegetables|Fruits|Milk|Bread|Chicken|Fish/.test(sub.name) ? "2-5 days" : "6+ months";
          const pInfo = insertProduct.run(
            name,
            brand,
            catId,
            `${brand} ${name}. Fresh stock delivered from your nearest ${APP_NAME} store in minutes.`,
            JSON.stringify({ category: sub.name, shelf_life: shelfLife }),
            sub.emoji,
            tagsRaw ?? "",
          );
          const productId = Number(pInfo.lastInsertRowid);
          productCount++;
          for (const u of units) {
            const vInfo = insertVariant.run(productId, u.unit, u.mrp);
            variants.push({ id: Number(vInfo.lastInsertRowid), mrp: u.mrp });
          }
        }
      }
    }

    let invCount = 0;
    for (const store of storeRows) {
      for (const v of variants) {
        const r = rand();
        if (store.type === "express" && r < 0.08) continue;
        const discount = rand() < 0.55 ? Math.round(rand() * 20) / 100 : 0;
        const price = Math.max(1, Math.round(v.mrp * (1 - discount)));
        const stock = store.type === "express" && r < 0.14 ? 0 : 3 + Math.floor(rand() * 40);
        insertInv.run(store.id, v.id, price, stock, 6);
        invCount++;
      }
    }

    return { skipped: false, stores: storeRows.length, products: productCount, variants: variants.length, inventory: invCount };
  });

  return tx();
}
