import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// ---------- Stores & delivery zones (Haversine radius replaces PostGIS) ----------
export const stores = sqliteTable("stores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull(), // 'express' | 'longtail' | 'night' | 'pharmacy'
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  radiusM: integer("radius_m").notNull().default(3500),
  prepMinutes: integer("prep_minutes").notNull().default(4),
  stressLevel: integer("stress_level").notNull().default(0),
  isDisrupted: integer("is_disrupted", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});

// ---------- Catalogue ----------
export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  parentId: integer("parent_id"),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  emoji: text("emoji").notNull().default("🛒"),
  sort: integer("sort").notNull().default(0),
});

export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    brand: text("brand").notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    description: text("description").notNull().default(""),
    attributes: text("attributes").notNull().default("{}"), // JSON
    emoji: text("emoji").notNull().default("🛒"),
    tags: text("tags").notNull().default(""),
  },
  (t) => [index("products_cat_idx").on(t.categoryId), index("products_name_idx").on(t.name)],
);

export const variants = sqliteTable(
  "variants",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    unitLabel: text("unit_label").notNull(),
    mrp: real("mrp").notNull(),
  },
  (t) => [index("variants_product_idx").on(t.productId)],
);

export const inventory = sqliteTable(
  "inventory",
  {
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    price: real("price").notNull(),
    stock: integer("stock").notNull().default(0),
    maxPerOrder: integer("max_per_order").notNull().default(6),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.variantId] }), index("inventory_variant_idx").on(t.variantId)],
);

export const pricingRules = sqliteTable("pricing_rules", {
  id: integer("id").primaryKey(),
  rules: text("rules").notNull(), // JSON PricingRules
});

export const riders = sqliteTable("riders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  rating: real("rating").notNull().default(4.7),
});

// ---------- Users & Auth (replaces Supabase Auth) ----------
export const users = sqliteTable("users", {
  id: text("id").primaryKey(), // UUID
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(), // scrypt salt:hash
  name: text("name"),
  phone: text("phone"),
  createdAt: text("created_at").notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(), // SHA-256 of cookie token
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const addresses = sqliteTable(
  "addresses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label").notNull().default("Home"),
    line1: text("line1").notNull(),
    area: text("area").notNull().default(""),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

// ---------- Checkout & Orders ----------
export const paymentSessions = sqliteTable("payment_sessions", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  storeId: integer("store_id")
    .notNull()
    .references(() => stores.id),
  addressId: integer("address_id")
    .notNull()
    .references(() => addresses.id),
  lines: text("lines").notNull(), // JSON [{variant_id, qty}]
  bill: text("bill").notNull(), // JSON Bill
  amount: real("amount").notNull(),
  status: text("status").notNull().default("open"), // 'open' | 'paid' | 'expired' | 'failed'
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
});

export const orders = sqliteTable(
  "orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id),
    addressSnapshot: text("address_snapshot").notNull(), // JSON
    bill: text("bill").notNull(), // JSON Bill
    paymentMode: text("payment_mode").notNull(),
    status: text("status").notNull().default("placed"),
    riderId: integer("rider_id").references(() => riders.id),
    etaMinutes: integer("eta_minutes").notNull(),
    placedAt: text("placed_at").notNull(),
    deliveredAt: text("delivered_at"),
  },
  (t) => [index("orders_user_idx").on(t.userId, t.placedAt)],
);

export const orderLines = sqliteTable(
  "order_lines",
  {
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => variants.id),
    name: text("name").notNull(),
    unitLabel: text("unit_label").notNull(),
    emoji: text("emoji").notNull(),
    qty: integer("qty").notNull(),
    unitPrice: real("unit_price").notNull(),
    mrp: real("mrp").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.variantId] })],
);

export const orderEvents = sqliteTable(
  "order_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    at: text("at").notNull(),
    note: text("note"),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.at)],
);

export const supportTickets = sqliteTable("support_tickets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  issueType: text("issue_type").notNull(),
  details: text("details").notNull(),
  proposedRefund: real("proposed_refund").notNull().default(0),
  status: text("status").notNull().default("open"),
  createdAt: text("created_at").notNull(),
});

// ---------- NEW: Goal-Based Personalization, Budgets, Replenishment & AI Memory ----------
export const userGoals = sqliteTable(
  "user_goals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    goalId: text("goal_id").notNull(),
    customLabel: text("custom_label"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("user_goals_user_idx").on(t.userId)],
);

export const userPreferences = sqliteTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  diet: text("diet").notNull().default("none"), // 'none' | 'veg' | 'vegan' | 'non_veg'
  allergies: text("allergies").notNull().default("[]"), // JSON string[] — sensitive user-provided data
  preferredCategories: text("preferred_categories").notNull().default("[]"), // JSON string[]
  shoppingFrequency: text("shopping_frequency").notNull().default("weekly"), // 'daily' | 'weekly' | 'biweekly' | 'monthly'
  onboardingCompleted: integer("onboarding_completed", { mode: "boolean" }).notNull().default(false),
  timezone: text("timezone"), // validated IANA timezone (defaults to Asia/Kolkata at runtime)
  updatedAt: text("updated_at").notNull(),
});

export const budgets = sqliteTable("budgets", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  period: text("period").notNull().default("monthly"), // 'weekly' | 'monthly'
  amount: real("amount").notNull().default(2500),
  savingsTarget: real("savings_target").notNull().default(0),
  categoryBudgets: text("category_budgets").notNull().default("{}"), // JSON Record<string, number>
  updatedAt: text("updated_at").notNull(),
});

export const purchaseHistory = sqliteTable(
  "purchase_history",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    variantId: integer("variant_id")
      .notNull()
      .references(() => variants.id),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    name: text("name").notNull(),
    unitLabel: text("unit_label").notNull(),
    qty: integer("qty").notNull(),
    unitPrice: real("unit_price").notNull(),
    purchasedAt: text("purchased_at").notNull(),
  },
  (t) => [index("purchase_history_user_idx").on(t.userId, t.purchasedAt), index("purchase_history_prod_idx").on(t.userId, t.productId)],
);

export const restockItems = sqliteTable(
  "restock_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    variantId: integer("variant_id")
      .notNull()
      .references(() => variants.id),
    name: text("name").notNull(),
    emoji: text("emoji").notNull().default("🛒"),
    unitLabel: text("unit_label").notNull(),
    estimatedDays: integer("estimated_days").notNull(),
    userOverrideDays: integer("user_override_days"),
    estimateSource: text("estimate_source").notNull().default("initial_estimate"), // 'initial_estimate' | 'history' | 'user'
    lastPurchasedAt: text("last_purchased_at").notNull(),
    nextRestockAt: text("next_restock_at").notNull(),
    snoozedUntil: text("snoozed_until"),
    dismissed: integer("dismissed", { mode: "boolean" }).notNull().default(false),
    disabled: integer("disabled", { mode: "boolean" }).notNull().default(false),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("restock_user_idx").on(t.userId, t.nextRestockAt)],
);

export const aiConversations = sqliteTable(
  "ai_conversations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Shopping chat"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    lastMessageAt: text("last_message_at"),
  },
  (t) => [index("ai_conv_user_idx").on(t.userId)],
);

export const aiMessages = sqliteTable(
  "ai_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'user' | 'assistant'
    content: text("content").notNull(),
    metadata: text("metadata"), // JSON MessageMetadata (Zod-validated)
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("ai_msg_conv_idx").on(t.conversationId)],
);

export const inAppNotifications = sqliteTable(
  "in_app_notifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // 'restock' | 'budget' | 'order' | 'orders' | 'system' | 'goal'
    title: text("title").notNull(),
    body: text("body").notNull(),
    meta: text("meta").notNull().default("{}"), // JSON
    actionUrl: text("action_url"),
    dedupeKey: text("dedupe_key"),
    read: integer("read", { mode: "boolean" }).notNull().default(false),
    readAt: text("read_at"),
    dismissed: integer("dismissed", { mode: "boolean" }).notNull().default(false),
    expiresAt: text("expires_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("notif_user_idx").on(t.userId, t.read)],
);

export const notificationPreferences = sqliteTable("notification_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  restockEnabled: integer("restock_enabled", { mode: "boolean" }).notNull().default(true),
  ordersEnabled: integer("orders_enabled", { mode: "boolean" }).notNull().default(true),
  budgetEnabled: integer("budget_enabled", { mode: "boolean" }).notNull().default(true),
  systemEnabled: integer("system_enabled", { mode: "boolean" }).notNull().default(true),
  updatedAt: text("updated_at").notNull(),
});

export const recommendationFeedback = sqliteTable(
  "recommendation_feedback",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: integer("product_id").notNull(),
    variantId: integer("variant_id"),
    feedbackType: text("feedback_type").notNull(),
    reason: text("reason"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("rec_feedback_user_idx").on(t.userId, t.active)],
);
