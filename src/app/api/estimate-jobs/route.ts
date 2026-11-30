import { getJob, listJobs } from "@/db/repositories/estimateJobs";
import { publicJob, reconcileJob } from "@/lib/estimate/queue";
import { jobActor, noStore } from "./_access";
export async function GET() {
  const actor = await jobActor();
  if (!actor) return Response.json({ ok: false, error: "Войдите в аккаунт." }, { status: 401 });
  try {
    const jobs = await listJobs(actor.orgId!);
    const current = await Promise.all(jobs.map(async job => {
      if (job.status === "failed") return job;
      const record = await getJob(job.id, actor.orgId!, false);
      return record ? publicJob(await reconcileJob(record)) : null;
    }));
    return Response.json({ ok: true, jobs: current.filter(Boolean) }, { headers: noStore });
  }
  catch { return Response.json({ ok: false, error: "Не удалось загрузить текущие обработки." }, { status: 503 }); }
}
