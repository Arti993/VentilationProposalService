import {readFile} from "node:fs/promises";
import {neon} from "@neondatabase/serverless";
const url=process.env.MIGRATION_DATABASE_URL??process.env.DATABASE_URL;
if(!url)throw new Error("Migration database required");
const sql=neon(url);
const parts=(await readFile(new URL("../drizzle/0012_automation_monitor.sql",import.meta.url),"utf8")).split("--> statement-breakpoint").map(s=>s.trim()).filter(Boolean);
await sql.transaction(parts.map(s=>sql.query(s)));
console.log("Migration 0012 applied: automation heartbeat monitoring");
