/** Run with MIGRATION_DATABASE_URL (direct endpoint), MONITOR_ROLE and MONITOR_ROLE_PASSWORD. Never prints a credential. */
import {neon} from "@neondatabase/serverless";
const url=process.env.MIGRATION_DATABASE_URL;
const role=process.env.MONITOR_ROLE??"kp_n8n_monitor";
const password=process.env.MONITOR_ROLE_PASSWORD;
if(!url||!/^kp_n8n_monitor(?:_[a-z0-9]+)?$/.test(role)||!password||!/^[a-zA-Z0-9_-]{48,128}$/.test(password))throw new Error("Direct migration URL, restricted role name and a 48+ character random password are required");
if(new URL(url).hostname.includes("-pooler."))throw new Error("Use the direct database endpoint");
const sql=neon(url);
const [exists]=await sql`select 1 from pg_roles where rolname=${role}`;
if(exists)throw new Error("Role already exists; refusing to rotate credentials implicitly");
await sql.transaction([
 sql.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`),
 sql.query(`GRANT USAGE ON SCHEMA public TO "${role}"`),
 sql.query(`GRANT EXECUTE ON FUNCTION claim_automation_alert(uuid),ack_automation_alert(uuid),release_automation_alert(uuid) TO "${role}"`),
]);
console.log("Restricted monitor role created; it has no business-table grants");
