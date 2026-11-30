/** Additive migration. Verify on an isolated Neon branch before production. */
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Укажите MIGRATION_DATABASE_URL или DATABASE_URL");
const sql = neon(url);
const statements = (await readFile(new URL("../drizzle/0010_estimate_history.sql", import.meta.url), "utf8"))
  .split("--> statement-breakpoint").map(s => s.trim()).filter(Boolean);
await sql.transaction(statements.map(s => sql.query(s)), {
  fetchOptions: { signal: AbortSignal.timeout(45000) },
});
console.log("Migration 0010 applied: retained organization reports and history index");
