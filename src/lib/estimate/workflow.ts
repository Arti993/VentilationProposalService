import { FatalError } from "workflow";
import { getJob, jobSql, finishJob, markJobFailed } from "../../db/repositories/estimateJobs.ts";
import { prepareEstimateRows } from "./prepare.ts";
import { processRows } from "../matcher/hybrid.ts";
import { createSession, computeStats } from "../agent/session.ts";

const BATCH = 3;
async function readCurrent(id: string, attempt: number) {
  const job = await getJob(id);
  if (!job || job.attempt !== attempt || job.status === "failed") throw new FatalError("ESTIMATE_JOB_INACTIVE");
  return job;
}
export async function prepareJob(id: string, attempt: number) {
  "use step";
  console.log("[estimate-job] prepare", id, attempt);
  const job = await readCurrent(id, attempt);
  if (job.status === "succeeded") return { pending: 0 };
  if (job.prepared) {
    const sql = jobSql();
    await sql`update estimate_jobs set status='processing',updated_at=now() where id=${id}::uuid and attempt=${attempt} and status='queued'`;
    return { pending: job.pending.length };
  }
  const rows = await prepareEstimateRows(job.input.rows, job.input.price, job.orgId);
  const matches = await processRows(rows, job.input.price, { useLlm: false, concurrency: 3, locale: job.input.locale });
  const positions = createSession(job.name, matches).positions;
  const pending = matches.flatMap((result, index) => result.source === "none" ? [index] : []);
  const results = Object.fromEntries(positions.map((p,index) => [String(index),p]));
  const sql = jobSql();
  await sql`update estimate_jobs set status='processing',prepared=true,input=${JSON.stringify({ ...job.input, rows })}::jsonb,
    results=${JSON.stringify(results)}::jsonb,pending=${JSON.stringify(pending)}::jsonb,processed=total-${pending.length},updated_at=now()
    where id=${id}::uuid and attempt=${attempt} and not prepared and status='queued'`;
  return { pending: pending.length };
}
export async function processJobBatch(id: string, attempt: number, offset: number) {
  "use step";
  console.log("[estimate-job] batch", id, attempt, offset);
  const job = await readCurrent(id, attempt);
  if (job.status === "succeeded" || job.completedBatch > offset) return;
  if (job.completedBatch !== offset) throw new FatalError("ESTIMATE_JOB_ORDER");
  const indices = job.pending.slice(offset, offset + BATCH);
  const rows = indices.map(i => job.input.rows[i]!);
  const matches = await processRows(rows, job.input.price, { concurrency: 3, locale: job.input.locale });
  const positions = createSession(job.name, matches).positions;
  const updates = Object.fromEntries(positions.map((p,i) => [String(indices[i]), { ...p, posNo: indices[i]! + 1 }]));
  const sql = jobSql();
  await sql`update estimate_jobs set results=results || ${JSON.stringify(updates)}::jsonb,
    completed_batch=${offset + indices.length},processed=processed+${indices.length},updated_at=now()
    where id=${id}::uuid and attempt=${attempt} and completed_batch=${offset} and status='processing'`;
}
export async function completeJob(id: string, attempt: number) {
  "use step";
  console.log("[estimate-job] finish", id, attempt);
  const job = await readCurrent(id, attempt);
  if (job.status === "succeeded") return;
  if (job.processed !== job.total || Object.keys(job.results).length !== job.total) throw new FatalError("ESTIMATE_JOB_INCOMPLETE");
  const positions = Object.values(job.results).sort((a,b) => a.posNo-b.posNo);
  await finishJob(job, { name: job.name, loadedAt: job.createdAt, positions, stats: computeStats(positions) });
}
export async function failJob(id: string, attempt: number) {
  "use step";
  console.error("[estimate-job] failed", id, attempt);
  await markJobFailed(id, attempt);
}
export async function estimateWorkflow(id: string, attempt: number) {
  "use workflow";
  try {
    const { pending } = await prepareJob(id, attempt);
    for (let offset = 0; offset < pending; offset += BATCH) await processJobBatch(id, attempt, offset);
    await completeJob(id, attempt);
  } catch (e) {
    await failJob(id, attempt);
    throw e;
  }
}
