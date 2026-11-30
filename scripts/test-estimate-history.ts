/** Isolated Neon branch only. All created records are synthetic and removed. */
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { listEstimates } from "../src/db/repositories/estimateHistory.ts";
import { estimateHistoryQuery } from "../src/shared/lib/estimate-history.ts";
import { getSession, saveSession } from "../src/db/repositories/sessions.ts";
import { resetConnection } from "../src/db/connection.ts";
const target = process.env.BENCH_DATABASE_URL;
const original = process.env.DATABASE_URL;
if (!target || !original || new URL(target).hostname.replace('-pooler', '') === new URL(original).hostname.replace('-pooler', '')) throw new Error("Требуется отдельная BENCH_DATABASE_URL");
process.env.DATABASE_URL = target;
const sql = neon(target);
const org = "estimate_history_" + randomUUID();
const other = "estimate_history_" + randomUUID();
const ids: string[] = [];
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
await sql`insert into organization(id,name,slug,created_at) values (${org},'History test',${org},now()),(${other},'Isolation test',${other},now())`;
async function seed(owner: string, name: string, complete = true, at = "2026-11-30T10:00:00.123456Z") {
 const id = randomUUID(); ids.push(id);
 await sql`insert into estimates(id,name,org_id,total_sum,total_count,priced_count,not_found_count,needs_human_count,off_topic_count,created_at,expires_at)
 values (${id},${name},${owner},246.9,2,1,1,0,0,${at},now()-interval '1 day')`;
 await sql`insert into estimate_positions(estimate_id,pos_no,line_no,name,qty,status,unit_price,total) values (${id},1,2,'Воздуховод',2,'priced',123.45,246.9)`;
 if (complete) await sql`insert into estimate_positions(estimate_id,pos_no,line_no,name,qty,status) values (${id},2,3,'Нет соответствия',1,'not_found')`;
 return id;
}
try {
 const saved = await seed(org, "Объект 100%_Тест.xlsx");
 await seed(other, "Чужая смета.xlsx");
 const partial = await seed(org, "Неполная запись", false);
 const demo = await seed("org_demo", "Временная смета");
 const [privateRow] = await sql`select retained from estimates where id=${saved}`;
 const [demoRow] = await sql`select retained from estimates where id=${demo}`;
 assert(privateRow.retained && !demoRow.retained, "Retention trigger mismatch");
 const read = await getSession(saved, org);
 assert(read?.positions[0].unitPrice === 123.45 && read.stats.totalSum === 246.9, "Saved snapshot expired or lost prices");
 assert(await getSession(saved, other) === null, "Foreign estimate disclosed");
 assert(await getSession(partial, org) === null, "Partial save returned");
 assert(await getSession(demo, "org_demo") === null, "Expired demo still available");
 console.log("Retained snapshots, tenant isolation, partial writes and demo expiry: PASS");

 // Exact fractional timestamp is preserved across all pages.
 for (let i = 0; i < 22; i++) await seed(org, "Смета " + i, true, "2026-11-30T10:00:00.123" + String(457 + i) + "Z");
 const empty = { q: "", at: null, id: null };
 const first = await listEstimates(org, empty);
 assert(first.estimates.length === 20 && first.nextCursor, "First page mismatch");
 const second = await listEstimates(org, estimateHistoryQuery(new URL("https://test/?cursor=" + encodeURIComponent(first.nextCursor))));
 const all = [...first.estimates, ...second.estimates];
 assert(all.length === 23 && new Set(all.map(e => e.id)).size === 23 && second.nextCursor === null, "Pagination skipped or repeated estimates");
 assert(all.every(e => e.name !== "Чужая смета.xlsx" && e.id !== partial), "Foreign/incomplete row in list");
 const search = await listEstimates(org, { ...empty, q: "100%_тест" });
 assert(search.estimates.length === 1 && search.estimates[0].id === saved, "Literal case-insensitive filename search failed");
 assert((await listEstimates(other, empty)).estimates.length === 1, "Isolation list mismatch");
 console.log("Search, organization isolation and microsecond pagination: PASS");

 const id = randomUUID(); ids.push(id);
 await saveSession(id, { name: "Новая.xlsx", loadedAt: new Date().toISOString(), positions: [{ posNo: 1, lineNo: 1, name: "Деталь", qty: 1, status: "not_found" }], stats: { total: 1, priced: 0, notFound: 1, needsHuman: 0, offTopic: 0, attention: 1, totalSum: 0 } }, { orgId: org });
 const [newRow] = await sql`select retained from estimates where id=${id}`;
 assert(newRow.retained && (await getSession(id, org))?.stats.priced === 0, "New save did not retain unpriced estimate");
 console.log("New saveSession roundtrip without prices: PASS");
} finally {
 await sql`delete from estimates where id=any(${ids}::text[])`;
 await sql`delete from organization where id in (${org},${other})`;
 await resetConnection();
 console.log("Synthetic estimate-history records removed");
}
