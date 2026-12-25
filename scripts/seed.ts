import { getSqlite } from "../src/lib/db";
import { seedCatalogue } from "../src/lib/db/seed-core";

const reset = process.argv.includes("--reset");
const result = seedCatalogue(getSqlite(), { resetCatalogue: reset });
console.log(result.skipped ? `✓ Database already seeded (${result.stores} stores). Pass --reset to reseed catalogue.` : `✓ Seeded SQLite:`, result);
