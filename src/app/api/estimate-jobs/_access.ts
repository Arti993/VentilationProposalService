import { getActor } from "@/lib/auth/guard";
import { isDemoOrg } from "@/lib/auth/org";
export async function jobActor() {
  const actor = await getActor();
  return actor && !actor.isAnonymous && actor.orgId && !isDemoOrg(actor.orgId) ? actor : null;
}
export const validJobId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export const noStore = { "Cache-Control": "private, no-store" };
