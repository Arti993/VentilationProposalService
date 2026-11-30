import { asLocale, localizedPath } from "@shared/i18n/config";
import { makeTranslator } from "@shared/i18n/messages";
import { localizedMetadata } from "@shared/i18n/metadata";
import { setRequestLocale } from "next-intl/server";

import { getTranslator } from "@shared/i18n/server";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { EstimateHistoryPage } from "@views/estimate-history/ui/EstimateHistoryPage";
export const dynamic = "force-dynamic";
const pageMetadata = { title: "История смет" };
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return localizedMetadata(pageMetadata, asLocale((await params).locale));
}
export default async function HistoryRoute(props: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await props.params).locale);
  setRequestLocale(locale);
  const $t = makeTranslator(locale);

 const actor = await getActor();
 if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) redirect(localizedPath("/login", locale));
 return <EstimateHistoryPage user={{ name: actor.name || actor.email || "Без имени", email: actor.email ?? "", image: actor.image }} />;
}
