import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Укажите базу для миграции");
const sql = neon(url);
const statements = (await readFile(new URL("../drizzle/0011_estimate_jobs.sql", import.meta.url), "utf8"))
  .split("--> statement-breakpoint").map(s => s.trim()).filter(Boolean);
await sql.transaction(statements.map(s => sql.query(s)), { fetchOptions: { signal: AbortSignal.timeout(45000) } });
console.log("Migration 0011 applied: persistent estimate jobs");
