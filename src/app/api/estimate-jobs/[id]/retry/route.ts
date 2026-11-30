import { withLocalizedResponse } from "@shared/i18n/api";
import { retryJob } from "@/db/repositories/estimateJobs";
import { dispatchJob, publicJob } from "@/lib/estimate/queue";
import { jobActor, noStore, validJobId } from "../../_access";
 async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await jobActor();
  if (!actor) return Response.json({ ok: false, error: "Войдите в аккаунт." }, { status: 401 });
  if (req.headers.get("origin") !== new URL(req.url).origin) return Response.json({ ok: false, error: "Недопустимый источник запроса." }, { status: 403 });
  const { id } = await params;
  if (!validJobId(id)) return Response.json({ ok: false, error: "Смета не найдена." }, { status: 404 });
  try {
    const job = await retryJob(id, actor.orgId!);
    if (!job) return Response.json({ ok: false, error: "Смета не найдена." }, { status: 404 });
    if (job.status === "failed") return Response.json({ ok: false, error: "Уже обрабатываются две сметы. Дождитесь завершения одной из них." }, { status: 409 });
    if (job.status !== "queued") return Response.json({ ok: true, job: publicJob(job) }, { headers: noStore });
    return Response.json({ ok: true, job: publicJob(await dispatchJob(job)) }, { status: 202, headers: noStore });
  } catch { return Response.json({ ok: false, error: "Не удалось повторить обработку." }, { status: 503 }); }
}

export const POST = withLocalizedResponse(handlePOST);
