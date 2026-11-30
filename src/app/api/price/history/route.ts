import { withLocalizedResponse } from "@shared/i18n/api";
import { NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { listPriceVersions, restorePriceVersion } from "@/db/repositories/priceVersions";
import { indexPriceInBackground } from "@/db/repositories/priceIndex";
import { PRICE_VERSION_ID, parseHistoryCursor } from "@shared/lib/price-history";
export const runtime = "nodejs";
export const maxDuration = 60;
async function actorForHistory() {
  const actor = await getActor();
  if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) return null;
  return actor;
}
 async function handleGET(req: Request) {
  const actor = await actorForHistory();
  if (!actor) return NextResponse.json({ ok: false, error: "Войдите в аккаунт своей организации." }, { status: 401 });
  const cursor = new URL(req.url).searchParams.get("cursor");
  try { parseHistoryCursor(cursor); } catch { return NextResponse.json({ ok: false, error: "Некорректная страница истории." }, { status: 400 }); }
  try { return NextResponse.json({ ok: true, ...await listPriceVersions(actor.orgId, cursor) }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch (e) { console.error("[price-history] list", e instanceof Error ? e.message : e); return NextResponse.json({ ok: false, error: "Не удалось загрузить историю прайса." }, { status: 503 }); }
}
 async function handlePOST(req: Request) {
  const actor = await actorForHistory();
  if (!actor) return NextResponse.json({ ok: false, error: "Войдите в аккаунт своей организации." }, { status: 401 });
  // Cookie-authenticated mutations are same-origin only, like Better Auth.
  if (req.headers.get("origin") !== new URL(req.url).origin) return NextResponse.json({ ok: false, error: "Недопустимый источник запроса." }, { status: 403 });
  let body: { versionId?: unknown; expectedVersionId?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "Некорректный запрос." }, { status: 400 }); }
  if (!body || typeof body.versionId !== "string" || !PRICE_VERSION_ID.test(body.versionId) ||
    !(body.expectedVersionId === null || typeof body.expectedVersionId === "string" && PRICE_VERSION_ID.test(body.expectedVersionId))) {
    return NextResponse.json({ ok: false, error: "Некорректная версия прайса." }, { status: 400 });
  }
  try {
    const result = await restorePriceVersion(actor.orgId, body.versionId, body.expectedVersionId);
    waitUntil(indexPriceInBackground(actor.orgId).then((r) => { if (r.error) console.error("[price-history] index", r.error); }));
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "P0002") return NextResponse.json({ ok: false, error: "Версия прайса не найдена." }, { status: 404 });
    if (code === "P0001") return NextResponse.json({ ok: false, error: "Прайс уже изменился. Обновите историю и выберите версию снова." }, { status: 409 });
    console.error("[price-history] restore", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "Не удалось подтвердить восстановление. Обновите историю и проверьте текущую версию." }, { status: 503 });
  }
}

export const GET = withLocalizedResponse(handleGET);
export const POST = withLocalizedResponse(handlePOST);
