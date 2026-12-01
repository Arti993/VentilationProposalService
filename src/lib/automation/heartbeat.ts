import { neon } from "@neondatabase/serverless";
export type AutomationSource = "notifications" | "reminders";
/** Observes existing authenticated polling; a monitoring failure must not consume or retry business events. */
export async function recordHeartbeat(source: AutomationSource): Promise<void> {
 try {
  if (!process.env.DATABASE_URL) throw new Error("Missing database");
  const sql = neon(process.env.DATABASE_URL);
  await sql.query("update automation_heartbeats set last_seen_at=now() where source=$1",[source],{fetchOptions:{signal:AbortSignal.timeout(3000)}});
 } catch {
  console.warn("[automation-monitor] heartbeat could not be recorded", source);
 }
}
