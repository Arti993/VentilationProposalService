import { neon } from "@neondatabase/serverless";
import type { EstimateRow } from "../../lib/estimate/parse.ts";
import type { PriceItem } from "../../lib/price/normalize.ts";
import type { EstimatePosition, EstimateSession } from "../../entities/estimate/model/types.ts";
import type { EstimateJobSummary } from "../../shared/lib/estimate-jobs.ts";
import { JOB_ERROR } from "../../shared/lib/estimate-jobs.ts";

import type { Locale } from "../../shared/i18n/config.ts";
export interface JobInput { locale?: Locale; rows: Omit<EstimateRow, "raw">[]; price: PriceItem[] }
export interface EstimateJob extends EstimateJobSummary {
  orgId: string; userId: string | null; runId: string | null; updatedAt: string;
  input: JobInput; results: Record<string, EstimatePosition>; pending: number[];
  prepared: boolean; completedBatch: number;
}
export function jobSql() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL не задан");
  return neon(process.env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(15000) } });
}
type Row = Record<string, unknown>;
export function jobSummary(row: Row): EstimateJobSummary {
  return { id: String(row.id), name: String(row.name), status: row.status as EstimateJobSummary["status"],
    total: Number(row.total), processed: Number(row.processed), attempt: Number(row.attempt),
    error: row.status === "failed" ? JOB_ERROR : null, createdAt: new Date(row.created_at as string).toISOString() };
}
export async function getJob(id: string, orgId?: string, includeInput = true): Promise<EstimateJob | null> {
  const sql = jobSql();
  const columns = includeInput ? "*" : "id,org_id,created_by,name,status,total,processed,attempt,error,created_at,updated_at,run_id";
  const [row] = await sql.query(`select ${columns} from estimate_jobs where id=$1::uuid and ($2::text is null or org_id=$2) and expires_at>now()`, [id, orgId ?? null]);
  if (!row) return null;
  return { ...jobSummary(row), orgId: row.org_id, userId: row.created_by, runId: row.run_id, updatedAt: new Date(row.updated_at).toISOString(),
    input: row.input ?? { rows: [], price: [] }, results: row.results ?? {}, pending: row.pending ?? [], prepared: row.prepared ?? false, completedBatch: row.completed_batch ?? 0 };
}
export async function listJobs(orgId: string): Promise<EstimateJobSummary[]> {
  const sql = jobSql();
  const rows = await sql`select id,name,status,total,processed,attempt,created_at from estimate_jobs where org_id=${orgId}
    and expires_at>now() and status<>'succeeded' order by created_at desc limit 20`;
  return rows.map(jobSummary);
}
export async function createJob(name: string, input: JobInput, owner: { orgId: string; userId?: string | null }, requestId: string) {
  const sql = jobSql();
  const [row] = await sql`select enqueue_estimate_job(${owner.orgId},${owner.userId ?? null},${requestId}::uuid,${name},${JSON.stringify(input)}::jsonb) as id`;
  return (await getJob(row.id, owner.orgId, false))!;
}
export async function markJobFailed(id: string, attempt: number, queuedOnly = false) {
  const sql = jobSql();
  await sql`update estimate_jobs set status='failed',error=${JOB_ERROR},updated_at=now()
    where id=${id}::uuid and attempt=${attempt} and status in ('queued','processing') and (not ${queuedOnly} or status='queued')`;
}
export async function retryJob(id: string, orgId: string): Promise<EstimateJob | null> {
  const sql = jobSql();
  await sql`select retry_estimate_job(${id}::uuid,${orgId})`;
  return getJob(id, orgId, false);
}
/** Final write is atomic and idempotent; failed writes never expose a partial estimate. */
export async function finishJob(job: EstimateJob, session: EstimateSession) {
  const sql = jobSql(); const s = session.stats;
  const positions = session.positions.map(p => ({ pos_no:p.posNo,line_no:p.lineNo,name:p.name,qty:p.qty,unit:p.unit??null,status:p.status,
    unit_price:p.unitPrice??null,total:p.total??null,matched_name:p.matchedName??null,reason:p.reason??null,source:p.source??null,confidence:p.confidence??null }));
  await sql.transaction([
    sql`select id from estimate_jobs where id=${job.id}::uuid for update`,
    sql`insert into estimates(id,name,total_sum,total_count,priced_count,not_found_count,needs_human_count,off_topic_count,org_id,created_by,created_at,expires_at,parse_ms,retained)
      select id::text,name,${s.totalSum},${s.total},${s.priced},${s.notFound},${s.needsHuman},${s.offTopic},org_id,created_by,created_at,now()+interval '365 days',
        least(2147483647,extract(epoch from (now()-created_at))*1000)::int,true from estimate_jobs
      where id=${job.id}::uuid and attempt=${job.attempt} and status='processing' on conflict(id) do nothing`,
    sql`insert into estimate_positions(estimate_id,pos_no,line_no,name,qty,unit,status,unit_price,total,matched_name,reason,source,confidence)
      select ${job.id},p.* from jsonb_to_recordset(${JSON.stringify(positions)}::jsonb)
      as p(pos_no int,line_no int,name text,qty numeric,unit text,status text,unit_price numeric,total numeric,matched_name text,reason text,source text,confidence numeric)
      where exists(select 1 from estimate_jobs where id=${job.id}::uuid and attempt=${job.attempt} and status='processing')
      and not exists(select 1 from estimate_positions where estimate_id=${job.id})`,
    sql`update estimate_jobs set status='succeeded',processed=total,error=null,input='{}'::jsonb,results='{}'::jsonb,pending='[]'::jsonb,updated_at=now()
      where id=${job.id}::uuid and attempt=${job.attempt} and status='processing'`,
  ]);
}
