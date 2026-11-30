import { neon } from "@neondatabase/serverless";
import { invalidatePriceCache } from "./price.ts";
import { parseHistoryCursor, type PriceHistoryPage, type PriceVersion } from "../../shared/lib/price-history.ts";

function database() { const url = process.env.DATABASE_URL; if (!url) throw new Error("DATABASE_URL не задан"); return neon(url); }
export async function listPriceVersions(orgId: string, cursor: string | null = null): Promise<PriceHistoryPage> {
  const { at, id } = parseHistoryCursor(cursor);
  const sql = database();
  const [row] = await sql.query(`select
    (select active_version_id::text from price_meta where org_id = $1) as active,
    coalesce((select jsonb_agg(v order by v.created_at desc, v.id desc) from (
      select id::text, file_name, item_count, created_at, source, restored_from::text
      from price_versions where org_id = $1
        and ($2::timestamptz is null or (created_at, id) < ($2::timestamptz, $3::uuid))
      order by created_at desc, id desc limit 21
    ) v), '[]'::jsonb) as versions`, [orgId, at, id], { fetchOptions: { signal: AbortSignal.timeout(15000) } });
  const all = row.versions as Array<{ id: string; file_name: string; item_count: number; created_at: string; source: PriceVersion["source"]; restored_from: string | null }>;
  const versions: PriceVersion[] = all.slice(0, 20).map((v) => ({ id: v.id, fileName: v.file_name,
    itemCount: v.item_count, createdAt: new Date(v.created_at).toISOString(), source: v.source, restoredFrom: v.restored_from }));
  const last = versions.at(-1);
  return { versions, activeVersionId: row.active, nextCursor: all.length > 20 && last ? `${all[19].created_at},${last.id}` : null };
}
export async function restorePriceVersion(orgId: string, versionId: string, expected: string | null) {
  const sql = database();
  const result = await sql.transaction([
    sql`select set_config('statement_timeout', '40s', true), set_config('lock_timeout', '5s', true)`,
    sql`select * from replace_versioned_price(${orgId}, null, null, ${versionId}::uuid, ${expected}::uuid)`,
  ], { fetchOptions: { signal: AbortSignal.timeout(45000) } });
  invalidatePriceCache(orgId);
  const row = result[1][0];
  return { fileName: String(row.file_name), inserted: Number(row.inserted), uploadedAt: new Date(row.uploaded_at as string).toISOString(), versionId: String(row.version_id) };
}
