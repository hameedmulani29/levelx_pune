# Database Schema (SQLite + Drizzle ORM)

Source of truth: `src/lib/db/schema.ts` and DDL bootstrap in `src/lib/db/index.ts`.
Database runs with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.

## Tables (22 Relational + 1 FTS5 Virtual Table)

### Store & Catalogue
- `stores` — `id`, `name`, `type`, `lat`, `lng`, `radius_m`, `prep_minutes`, `stress_level`, `is_disrupted`, `created_at`
- `categories` — `id`, `parent_id` (self FK), `name`, `slug` (UNIQUE), `emoji`, `sort`
- `products` — `id`, `name`, `brand`, `category_id` (FK), `description`, `attributes` (JSON), `emoji`, `tags`
- `products_fts` — **FTS5 virtual table** (`name`, `brand`, `description`, `tags`) synced via `products_ai`, `products_ad`, `products_au` triggers
- `variants` — `id`, `product_id` (FK cascade), `unit_label`, `mrp`
- `inventory` — `PK(store_id, variant_id)`, `price`, `stock`, `max_per_order`
- `pricing_rules` — `id = 1`, `rules` (JSON)
- `riders` — `id`, `name`, `rating`

### Users, Auth & Addresses
- `users` — `id` (UUID PK), `email` (UNIQUE), `password_hash` (`salt:scrypt`), `name`, `phone`, `created_at`
- `sessions` — `id` (PK), `user_id` (FK cascade), `token_hash` (UNIQUE SHA-256), `expires_at`, `created_at`
- `addresses` — `id`, `user_id` (FK cascade), `label`, `line1`, `area`, `lat`, `lng`, `created_at`

### Checkout, Orders & Support
- `payment_sessions` — `id` (UUID PK), `user_id`, `store_id`, `address_id`, `lines` (JSON), `bill` (JSON), `amount`, `status`, `expires_at`, `created_at`
- `orders` — `id`, `user_id`, `store_id`, `address_snapshot` (JSON), `bill` (JSON), `payment_mode`, `status`, `rider_id`, `eta_minutes`, `placed_at`, `delivered_at`
- `order_lines` — `PK(order_id, variant_id)`, `name`, `unit_label`, `emoji`, `qty`, `unit_price`, `mrp`
- `order_events` — `id`, `order_id` (FK cascade), `status`, `at`, `note`
- `support_tickets` — `id`, `order_id`, `user_id`, `issue_type`, `details`, `proposed_refund`, `status`, `created_at`

### Zuno Personalization, Budgets, Replenishment & AI Memory
- `user_goals` — `id`, `user_id` (FK cascade), `goal_id`, `custom_label`, `created_at`
- `user_preferences` — `user_id` (PK FK), `diet`, `allergies` (JSON), `preferred_categories` (JSON), `shopping_frequency`, `onboarding_completed`, `updated_at`
- `budgets` — `user_id` (PK FK), `period` (`weekly`|`monthly`), `amount`, `savings_target`, `category_budgets` (JSON), `updated_at`
- `purchase_history` — `id`, `user_id`, `order_id`, `product_id`, `variant_id`, `category_id`, `name`, `unit_label`, `qty`, `unit_price`, `purchased_at`
- `restock_items` — `id`, `user_id`, `product_id`, `variant_id`, `name`, `emoji`, `unit_label`, `estimated_days`, `user_override_days`, `estimate_source` (`initial_estimate`|`history`|`user`), `last_purchased_at`, `next_restock_at`, `snoozed_until`, `dismissed`, `disabled`, `updated_at`
- `ai_conversations` — `id` (PK), `user_id` (FK cascade), `title`, `created_at`, `updated_at`
- `ai_messages` — `id`, `conversation_id` (FK cascade), `role`, `content`, `created_at`
- `in_app_notifications` — `id`, `user_id` (FK cascade), `type`, `title`, `body`, `meta` (JSON), `read`, `created_at`

## Migrations & Seeding
- `src/lib/db/index.ts` applies idempotent `CREATE TABLE IF NOT EXISTS` DDL on first boot.
- `drizzle.config.ts` is configured (`schema: ./src/lib/db/schema.ts`, `out: ./drizzle`) for formal Drizzle Kit migrations in future phases.
- Run `npm run db:seed` to populate catalogue data (`--reset` wipes & reseeds catalogue tables).
