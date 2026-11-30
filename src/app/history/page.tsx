import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { EstimateHistoryPage } from "@views/estimate-history/ui/EstimateHistoryPage";
export const dynamic = "force-dynamic";
export const metadata = { title: "История смет" };
export default async function HistoryRoute() {
 const actor = await getActor();
 if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) redirect("/login");
 return <EstimateHistoryPage user={{ name: actor.name || actor.email || "Без имени", email: actor.email ?? "", image: actor.image }} />;
}
