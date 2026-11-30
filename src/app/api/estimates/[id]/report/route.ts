import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { getSession } from "@/db/repositories/sessions";
import { buildEstimateReport } from "@/lib/estimate/report";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) {
    return Response.json({ ok: false, error: "Войдите в аккаунт своей организации." }, { status: 401 });
  }
  try {
    const { id } = await context.params;
    const session = await getSession(id, actor.orgId);
    if (!session) return Response.json({ ok: false, error: "Смета не найдена." }, { status: 404 });
    const data = await buildEstimateReport(session);
    const fileName = "Отчёт_" + session.name.replace(/\.[^.]+$/, "") + ".docx";
    return new Response(new Uint8Array(data), { headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="report.docx"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    } });
  } catch (e) {
    console.error("[estimate-report]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, error: "Не удалось скачать отчёт. Попробуйте ещё раз." }, { status: 503 });
  }
}
