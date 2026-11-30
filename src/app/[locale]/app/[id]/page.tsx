import { asLocale, localizedPath } from "@shared/i18n/config";
import { makeTranslator } from "@shared/i18n/messages";
import { localizedMetadata } from "@shared/i18n/metadata";
import { setRequestLocale } from "next-intl/server";

import { getTranslator } from "@shared/i18n/server";
import { notFound, redirect } from "next/navigation";
import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { getSession } from "@/db/repositories/sessions";
import { SavedEstimatePage } from "@views/estimate-history/ui/SavedEstimatePage";
export const dynamic = "force-dynamic";
const pageMetadata = { title: "Отчёт по смете" };
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return localizedMetadata(pageMetadata, asLocale((await params).locale));
}
export default async function SavedEstimateRoute({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);
  const $t = makeTranslator(locale);

 const actor = await getActor();
 if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) redirect(localizedPath("/login", locale));
 const { id } = await params;
 const session = await getSession(id, actor.orgId);
 if (!session) notFound();
 return <SavedEstimatePage id={id} session={session} user={{ name: actor.name || actor.email || "Без имени", email: actor.email ?? "", image: actor.image }} />;
}
