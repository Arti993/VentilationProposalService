import { randomUUID } from "node:crypto";
export interface Alert {status:"down"|"healthy"; missing:string[]}
export interface MonitorStore {
 claim(token:string):Promise<Alert|null>;
 acknowledge(token:string):Promise<boolean>;
 release(token:string):Promise<void>;
}
const labels:Record<string,string>={notifications:"Уведомления о новых КП",reminders:"Напоминания по КП"};
export function alertText(alert:Alert):string {
 return alert.status === "healthy"
  ? "✅ n8n: автоматизации снова работают. Оба сценария возобновили успешные опросы сервиса."
  : "⚠️ n8n: пропущены ожидаемые запуски\n\n"+alert.missing.map(key=>labels[key]??"Сценарий автоматизации").join("\n")+"\n\nПроверьте, включён ли компьютер, запущен ли n8n и опубликованы ли сценарии. Причиной также может быть ошибка сети или API. Загрузка смет и расчёты на сайте продолжают работать.";
}
/** Lease + acknowledge only after delivery. Telegram has no idempotency key: a crash after delivery can cause a repeat. */
export async function checkAutomation(store:MonitorStore, send:(text:string)=>Promise<void>):Promise<"unchanged"|"down"|"healthy"> {
 const token=randomUUID();
 const alert=await store.claim(token);
 if(!alert)return "unchanged";
 try {
  await send(alertText(alert));
  if(!await store.acknowledge(token))throw new Error("Alert lease lost");
  return alert.status;
 } catch(error) {
  await store.release(token);
  throw error;
 }
}
