import { neon } from "@neondatabase/serverless";
import type { EstimateHistoryPage } from "../../shared/lib/estimate-history.ts";

/** Only complete saved checks, scoped to the authenticated organization. */
export async function listEstimates(
  orgId: string,
  query: { q: string; at: string | null; id: string | null },
): Promise<EstimateHistoryPage> {
  if (!orgId) throw new Error("Не указана организация");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL не задан");
  const sql = neon(url);
  const rows = await sql.query(`
    select e.id, e.name, e.created_at, e.total_sum, e.total_count, e.priced_count,
           e.not_found_count + e.needs_human_count as attention_count,
           to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at
      from estimates e
     where e.org_id = $1 and (e.retained or e.expires_at > now())
       and e.total_count > 0
       and e.total_count = (select count(*) from estimate_positions p where p.estimate_id = e.id)
       and ($2 = '' or strpos(lower(e.name), lower($2)) > 0)
       and ($3::timestamptz is null or (e.created_at, e.id) < ($3::timestamptz, $4::text))
     order by e.created_at desc, e.id desc limit 21`,
    [orgId, query.q, query.at, query.id],
    { fetchOptions: { signal: AbortSignal.timeout(15000) } },
  );
  const estimates = rows.slice(0, 20).map(e => ({
    id: String(e.id), name: String(e.name), createdAt: new Date(e.created_at as string).toISOString(),
    totalSum: Number(e.total_sum), totalCount: Number(e.total_count),
    pricedCount: Number(e.priced_count), attentionCount: Number(e.attention_count),
  }));
  return { estimates, nextCursor: rows.length > 20 ? `${rows[19].cursor_at},${rows[19].id}` : null };
}
