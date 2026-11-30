import { withLocalizedResponse } from "@shared/i18n/api";
import { getJob } from "@/db/repositories/estimateJobs";
import { publicJob, reconcileJob } from "@/lib/estimate/queue";
import { jobActor, noStore, validJobId } from "../_access";
 async function handleGET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await jobActor();
  if (!actor) return Response.json({ ok: false, error: "Войдите в аккаунт." }, { status: 401 });
  const { id } = await params;
  if (!validJobId(id)) return Response.json({ ok: false, error: "Смета не найдена." }, { status: 404 });
  try {
    const job = await getJob(id, actor.orgId!, false);
    if (!job) return Response.json({ ok: false, error: "Смета не найдена." }, { status: 404 });
    return Response.json({ ok: true, job: publicJob(await reconcileJob(job)) }, { headers: noStore });
  } catch { return Response.json({ ok: false, error: "Не удалось проверить состояние сметы." }, { status: 503 }); }
}

export const GET = withLocalizedResponse(handleGET);
