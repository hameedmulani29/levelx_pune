/**
 * Drizzle Kit configuration for formal SQLite migrations.
 * Install `drizzle-kit` as a devDependency when generating migrations (`npx drizzle-kit generate`).
 */
const config = {
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.DATABASE_PATH ?? "./data/zuno.db",
  },
};

export default config;
