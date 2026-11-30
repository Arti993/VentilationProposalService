import type { Locale } from "../../shared/i18n/config.ts";
import { start, getRun } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { estimateWorkflow } from "./workflow";
import { createJob, getJob, jobSql, markJobFailed, type EstimateJob, type JobInput } from "../../db/repositories/estimateJobs.ts";
import { loadPrice } from "../../db/repositories/price.ts";
import type { SessionOwner } from "../../db/repositories/sessions.ts";

export function publicJob(job: EstimateJob) {
  const { id, name, status, total, processed, attempt, error, createdAt } = job;
  return { id, name, status, total, processed, attempt, error, createdAt };
}
export async function dispatchJob(job: EstimateJob) {
  if (job.status !== "queued" || job.runId) return job;
  try {
    let runId: string;
    try {
      const run = await start(estimateWorkflow, [job.id, job.attempt], {
        experimental_hook: { token: `estimate:${job.id}:${job.attempt}`, experimental_minRetention: "7 days" },
      });
      runId = run.runId;
    } catch (e) {
      if (!HookConflictError.is(e) || !e.conflictingRunId) throw e;
      runId = e.conflictingRunId;
    }
    const sql = jobSql();
    await sql`update estimate_jobs set run_id=${runId} where id=${job.id}::uuid and attempt=${job.attempt}`;
  } catch (e) {
    console.error("[estimate-job] dispatch failed", job.id, e instanceof Error ? e.message : "Unknown error");
    // An uncertain start may already be processing. Never overwrite that state.
    await markJobFailed(job.id, job.attempt, true);
  }
  return (await getJob(job.id, job.orgId, false))!;
}
export async function queueEstimate(name: string, rows: JobInput["rows"], owner: SessionOwner, requestId: string, locale: Locale = "ru") {
  const price = await loadPrice(owner.orgId);
  const job = await createJob(name, { rows, price, locale }, owner, requestId);
  return publicJob(await dispatchJob(job));
}
export async function reconcileJob(job: EstimateJob) {
  if (job.runId && ["queued", "processing"].includes(job.status) && Date.now()-Date.parse(job.updatedAt)>60000) {
    try {
      const status = await getRun(job.runId).status;
      if (["failed", "cancelled"].includes(status)) {
        await markJobFailed(job.id, job.attempt);
        return (await getJob(job.id, job.orgId, false))!;
      }
    } catch { /* A metadata outage must not cancel a running calculation. */ }
  }
  return job;
}
