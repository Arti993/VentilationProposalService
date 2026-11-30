/** Actual Next.js + local durable runtime, synthetic organization on an isolated database. */
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { replacePrice } from "../src/db/repositories/price.ts";
import { normalize } from "../src/lib/price/normalize.ts";
import { createJob, getJob, retryJob, markJobFailed } from "../src/db/repositories/estimateJobs.ts";
import { prepareJob, processJobBatch, completeJob } from "../src/lib/estimate/workflow.ts";
import { getSession } from "../src/db/repositories/sessions.ts";
import { resetConnection } from "../src/db/connection.ts";
const target = process.env.BENCH_DATABASE_URL, original = process.env.ORIGINAL_DATABASE_URL;
if (!target || !original || new URL(target).hostname === new URL(original).hostname) throw new Error("Isolated test database required");
if (process.env.DATABASE_URL !== target || !process.env.POLZA_BASE_URL?.startsWith("http://127.0.0.1:3002/")) throw new Error("Unsafe test environment");
const sql = neon(target), base = "http://localhost:3000";
const testLocale = process.env.TEST_LOCALE === "en" ? "en" : "ru";
const email = "queue_" + randomUUID() + "@example.test";
const other = "queue_test_" + randomUUID();
let org: string | null = null, userId: string | null = null, cookie = "";
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const sleep = (ms:number) => new Promise(resolve => setTimeout(resolve,ms));
async function api(path: string, init: RequestInit = {}) {
 const response = await fetch(base + path, { ...init, headers: { cookie, origin: base, ...init.headers } });
 const data = await response.json(); return { response, data };
}
try {
 const signup = await fetch(base + "/api/auth/sign-up/email", { method: "POST", headers: { origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Queue integration", email, password: "test_" + randomUUID() }) });
 const signed = await signup.json();
 assert(signup.ok && signed.user?.id, "Test signup failed (HTTP " + signup.status + ")");
 userId = signed.user.id;
 cookie = signup.headers.getSetCookie().map(value => value.split(";")[0]).join("; ") + `; kp_locale=${testLocale}`;
 const [member] = await sql`select organization_id from member where user_id=${userId} limit 1`;
 org = member.organization_id;
 assert(org, "Personal organization missing");
 await sql`insert into organization(id,name,slug,created_at) values (${other},'Queue isolation',${other},now())`;
 const items = [{ ...normalize("Воздуховод спирально-навивной 315",123.45,0), id:"p0" }];
 await replacePrice(org, items, "snapshot.xlsx");
 console.log("Synthetic account and price ready");

 // A real HTTP upload starts the durable runtime; no status polling drives the work.
 const requestId = randomUUID();
 const text = Array.from({length:216},(_,i)=>`${i+1}. Воздуховод спирально-навивной 315 | 2 м.п.`).concat(["217. отвод 90 на 315 | 1 шт", "218. отвод 45 на 315 | 2 шт"]).join("\n");
 function form() { const f = new FormData();f.append("file",new File([text],"queue-test.txt",{type:"text/plain"}));return f; }
 const start = performance.now();
 const {response:upload,data:queued} = await api("/api/estimate", { method:"POST",headers:{Prefer:"respond-async","Idempotency-Key":requestId},body:form() });
 assert(upload.status===202 && queued.job?.id,"Upload did not return queued job (HTTP "+upload.status+")");
 const id = queued.job.id;
 console.log("HTTP upload acknowledged: "+Math.round(performance.now()-start)+" ms; job "+queued.job.status);
 await replacePrice(org, [{...items[0],price:9999}], "new-price.xlsx");
 const duplicate = await api("/api/estimate",{method:"POST",headers:{Prefer:"respond-async","Idempotency-Key":requestId},body:form()});
 assert(duplicate.data.job?.id===id,"Idempotent upload created another job");
 const [count] = await sql`select count(*)::int as n from estimate_jobs where org_id=${org} and request_id=${requestId}::uuid`;
 assert(count.n===1,"Duplicate queue record");
 let state: string = "";
 for(let i=0;i<90;i++) {
  const [row] = await sql`select status from estimate_jobs where id=${id}::uuid`;state=row.status;
  if(state==='succeeded'||state==='failed')break;
  await sleep(1000);
 }
 assert(state==='succeeded',"Durable workflow did not finish: "+state);
 const {response:resultResponse,data:result}=await api(`/api/estimate-jobs/${id}/result`);
 assert(resultResponse.ok && result.session.positions.length===218,"Completed result missing rows");
 assert(result.session.positions[0].unitPrice===123.45,"Queued calculation used replacement price");
 assert(result.session.stats.totalSum===53330.4,"Incorrect saved total");
 const [cleaned] = await sql`select input,results from estimate_jobs where id=${id}::uuid`;
 assert(Object.keys(cleaned.input).length===0 && Object.keys(cleaned.results).length===0,"Completed job retained its temporary snapshot");
 const {data:history} = await api("/api/estimates");
 assert(history.estimates.some((entry:{id:string})=>entry.id===id),"Ready job missing from estimate history");
 const download=await fetch(base+`/api/estimates/${id}/report`,{headers:{cookie}});
 const reportBuffer = Buffer.from(await download.arrayBuffer());
 assert(download.ok && reportBuffer.byteLength>1000,"Saved report download failed");
 if (testLocale === "en") {
  const {default:mammoth} = await import("mammoth");
  const {value} = await mammoth.extractRawText({buffer:reportBuffer});
  assert(value.includes("RUB") && !value.includes("Отчёт по проверке сметы"), "HTTP report was not localized");
  assert(download.headers.get("content-disposition")?.includes("Report_"), "English report filename missing");
 }
 console.log("Durable HTTP flow, duplicate upload, frozen price, history and DOCX: PASS");

 const rows=[{name:"отвод 90 на 315",qty:1,lineNo:1},{name:"отвод 45 на 315",qty:1,lineNo:2},{name:"отвод на 315",qty:1,lineNo:3},{name:"отвод ещё 315",qty:1,lineNo:4}];
 const job=await createJob("Retry test",{rows,price:items},{orgId:org,userId},randomUUID());
 assert(await getJob(job.id,other)===null,"Foreign job disclosed");
 await prepareJob(job.id,1); await processJobBatch(job.id,1,0);
 const before=await getJob(job.id,org);assert(before?.processed===3,"Batch progress was not persisted");
 const callsBefore=(await (await fetch("http://127.0.0.1:3002/calls")).json()).calls;
 await processJobBatch(job.id,1,0);
 const callsAfter=(await (await fetch("http://127.0.0.1:3002/calls")).json()).calls;
 assert(callsBefore===callsAfter,"A replay called the model again");
 await markJobFailed(job.id,1); const retried=await retryJob(job.id,org);assert(retried?.attempt===2,"Retry did not increment attempt");
 await prepareJob(job.id,2); await processJobBatch(job.id,2,0); await processJobBatch(job.id,2,3);
 await Promise.all([completeJob(job.id,2),completeJob(job.id,2)]);
 const [positions]=await sql`select count(*)::int as n from estimate_positions where estimate_id=${job.id}`;
 assert(positions.n===4,"Concurrent completion duplicated positions");
 console.log("Tenant isolation, persisted progress, replay, retry and atomic completion: PASS");

 const largeRows=Array.from({length:5000},(_,i)=>({name:"Воздуховод спирально-навивной 315",qty:1,lineNo:i+1}));
 const large=await createJob("5000 rows",{rows:largeRows,price:items},{orgId:org,userId},randomUUID());
 const largeStart=performance.now();
 await prepareJob(large.id,1);await completeJob(large.id,1);
 const savedLarge=await getSession(large.id,org);
 assert(savedLarge?.positions.length===5000 && savedLarge.stats.totalSum===617250,"Large estimate lost rows or original prices");
 console.log("Prepare, atomic save and HTTP read of 5000 positions: PASS ("+Math.round(performance.now()-largeStart)+" ms)");

 const owner={orgId:other};
 const sameKey=randomUUID();
 const [a,b]=await Promise.all([createJob('a',{rows:rows.slice(0,1),price:[]},owner,sameKey),createJob('a',{rows:rows.slice(0,1),price:[]},owner,sameKey)]);
 assert(a.id===b.id,"Concurrent duplicate enqueue admitted twice");
 await createJob('b',{rows:rows.slice(0,1),price:[]},owner,randomUUID());
 let denied=false;try{await createJob('c',{rows:rows.slice(0,1),price:[]},owner,randomUUID());}catch(e){denied=(e as {code?:string}).code==='P0001';}
 assert(denied,"Organization queue cap bypassed");
 console.log("Concurrent idempotency and queue capacity: PASS");
} finally {
 // Scope every deletion to the two synthetic organizations/user created above.
 if(!userId){const [u]=await sql`select id from "user" where email=${email}`;userId=u?.id??null;}
 if(!org&&userId){const [m]=await sql`select organization_id from member where user_id=${userId}`;org=m?.organization_id??null;}
 const orgs=[other,...(org?[org]:[])];
 await sql.transaction([
  sql`delete from estimates where org_id=any(${orgs}::text[])`,
  sql`delete from estimate_jobs where org_id=any(${orgs}::text[])`,
  sql`delete from price_items where org_id=any(${orgs}::text[])`,
  sql`delete from price_meta where org_id=any(${orgs}::text[])`,
  sql`delete from price_versions where org_id=any(${orgs}::text[])`,
  sql`delete from organization where id=any(${orgs}::text[])`,
  sql`delete from "user" where id=${userId}`,
 ]);
 await resetConnection();console.log("Synthetic queue test records removed");
}
