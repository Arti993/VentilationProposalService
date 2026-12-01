import { neon } from "@neondatabase/serverless";
import { checkAutomation, type Alert } from "../../../src/lib/automation/monitor.ts";
const url=process.env.N8N_MONITOR_DATABASE_URL;
const bot=process.env.TELEGRAM_BOT_TOKEN, chat=process.env.TELEGRAM_CHAT_ID;
if(!url||!bot||!chat)throw new Error("Configure N8N_MONITOR_DATABASE_URL, TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID");
const sql=neon(url);
try {
 const state=await checkAutomation({
  async claim(token){const rows=await sql`select * from claim_automation_alert(${token}::uuid)`;return rows[0] as Alert??null;},
  async acknowledge(token){const [row]=await sql`select ack_automation_alert(${token}::uuid) as ok`;return row.ok;},
  async release(token){await sql`select release_automation_alert(${token}::uuid)`;},
 },async text=>{
  let response:Response;
  try {response=await fetch(`https://api.telegram.org/bot${bot}/sendMessage`,{
   method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chat,text}),signal:AbortSignal.timeout(15000),
  });}catch{throw new Error("Telegram transport unavailable");}
  const data=await response.json();
  if(!response.ok||data.ok!==true)throw new Error("Telegram did not accept the alert");
 });
 console.log("Automation monitor:",state);
}catch{console.error("Automation monitor failed; check database and Telegram connectivity. No delivery acknowledgement was recorded.");process.exitCode=1;}
