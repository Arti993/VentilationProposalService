import { withLocalizedResponse } from "@shared/i18n/api";
import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { listEstimates } from "@/db/repositories/estimateHistory";
import { estimateHistoryQuery } from "@shared/lib/estimate-history";

export const runtime = "nodejs";

 async function handleGET(req: Request) {
  const actor = await getActor();
  if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) {
    return NextResponse.json({ ok: false, error: "Войдите в аккаунт своей организации." }, { status: 401 });
  }
  let query;
  try {
    query = estimateHistoryQuery(new URL(req.url));
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
  try {
    return NextResponse.json({ ok: true, ...await listEstimates(actor.orgId, query) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    console.error("[estimate-history]", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "Не удалось загрузить историю смет." }, { status: 503 });
  }
}

export const GET = withLocalizedResponse(handleGET);
