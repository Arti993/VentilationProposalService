import { notFound, redirect } from "next/navigation";
import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
import { getSession } from "@/db/repositories/sessions";
import { SavedEstimatePage } from "@views/estimate-history/ui/SavedEstimatePage";
export const dynamic = "force-dynamic";
export const metadata = { title: "Отчёт по смете" };
export default async function SavedEstimateRoute({ params }: { params: Promise<{ id: string }> }) {
 const actor = await getActor();
 if (!actor || actor.isAnonymous || !actor.orgId || isDemoOrg(actor.orgId)) redirect("/login");
 const { id } = await params;
 const session = await getSession(id, actor.orgId);
 if (!session) notFound();
 return <SavedEstimatePage id={id} session={session} user={{ name: actor.name || actor.email || "Без имени", email: actor.email ?? "", image: actor.image }} />;
}
