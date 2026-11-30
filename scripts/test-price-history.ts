/** Real integration checks on an isolated branch only. Creates disposable synthetic orgs. */
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { replacePrice, loadPrice } from "../src/db/repositories/price.ts";
import { listPriceVersions, restorePriceVersion } from "../src/db/repositories/priceVersions.ts";
import { normalize } from "../src/lib/price/normalize.ts";
const target = process.env.BENCH_DATABASE_URL;
const original = process.env.DATABASE_URL;
if (!target || !original || new URL(target).hostname.replace('-pooler','') === new URL(original).hostname.replace('-pooler','')) throw new Error("Требуется отдельная BENCH_DATABASE_URL");
process.env.DATABASE_URL = target;
const sql = neon(target);
const org = 'history_test_' + randomUUID();
const other = 'history_test_' + randomUUID();
const items = (n: number, price: number, prefix = 'p') => Array.from({length:n},(_,i)=>({...normalize('Воздуховод спирально-навивной 315',price+i/100,i),id:prefix+i}));
function assert(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
const rejected = async (fn: () => Promise<unknown>, code: string) => {
  try { await fn(); } catch (e) { assert((e as { code?: string }).code === code, 'Unexpected SQL error: ' + (e as Error).message); return; }
  throw new Error('Expected failure ' + code);
};
await sql`insert into organization(id,name,slug,created_at) values (${org},'History test',${org},now()),(${other},'Isolation test',${other},now())`;
try {
  // An existing pre-feature price is captured once, before its replacement.
  await sql`insert into price_items(org_id,code,raw_name,price,type,dims_key,dims) values (${org},'legacy','Старый прайс',123.45,'duct_spiral','315','[315]'::jsonb)`;
  await sql`insert into price_meta(org_id,file_name,item_count) values (${org},'legacy.xlsx',1)`;
  await replacePrice(org,items(216,100),'first.xlsx');
  let page = await listPriceVersions(org);
  assert(page.versions.length===2 && page.versions[0].source==='upload' && page.versions[1].source==='baseline','Baseline missing or sorted incorrectly');
  const first = page.versions[0]; const baseline = page.versions[1];
  await replacePrice(org,items(1,900),'second.xlsx');
  page = await listPriceVersions(org); const secondId=page.activeVersionId;
  const restored = await restorePriceVersion(org,first.id,secondId);
  const actual = await loadPrice(org);
  assert(actual.length===216 && actual[0].price===100 && restored.fileName==='first.xlsx','Prices or file not restored');
  const [savedFirst] = await sql`select items from price_versions where id=${first.id}::uuid`;
  const [restoredRows] = await sql`select items from price_versions where id=${restored.versionId}::uuid`;
  assert(JSON.stringify(savedFirst.items)===JSON.stringify(restoredRows.items),'Snapshot changed during restore');
  await rejected(()=>restorePriceVersion(org,baseline.id,secondId),'P0001');
  await rejected(()=>restorePriceVersion(other,first.id,null),'P0002');
  await rejected(()=>restorePriceVersion(org,randomUUID(),restored.versionId),'P0002');
  console.log('Restore, stale-write protection, baseline and tenant isolation: PASS');
  // Simulate another server instance changing the price without invalidating this cache.
  await loadPrice(org);
  await sql`select * from replace_versioned_price(${org},null,null,${baseline.id}::uuid,${restored.versionId}::uuid)`;
  assert((await loadPrice(org))[0].price===123.45,'Another instance kept an obsolete cached price');
  const activeBaseline=(await listPriceVersions(org)).activeVersionId;
  await restorePriceVersion(org,first.id,activeBaseline);
  console.log('Cross-instance cache revision check: PASS');

  // A failure after deletion/row insertion rolls back history and active metadata too.
  const before = await listPriceVersions(org);
  const broken=items(300,100); broken[299].price=1e20;
  await rejected(()=>replacePrice(org,broken,'broken.xlsx'),'22003');
  const after=await listPriceVersions(org);
  assert(after.activeVersionId===before.activeVersionId && after.versions.length===before.versions.length,'History changed after failed upload');
  const [retainedRows]=await sql`select count(*)::int as n from price_items where org_id=${org}`;
  assert(retainedRows.n===216,'Current price changed after failure');
  console.log('Atomic rollback of rows, metadata and snapshots: PASS');

  const start=performance.now();await replacePrice(org,items(5000,250),'large.xlsx');
  console.log('Upload + snapshot 5000 items: '+Math.round(performance.now()-start)+' ms');
  assert((await loadPrice(org)).length===5000,'Large price truncated');
  await replacePrice(other,items(1,33),'other.xlsx');
  page=await listPriceVersions(org);
  const concurrent=await Promise.allSettled([
    restorePriceVersion(org,first.id,page.activeVersionId),
    restorePriceVersion(org,baseline.id,page.activeVersionId),
  ]);
  assert(concurrent.filter((r)=>r.status==='fulfilled').length===1,'Concurrent restores both overwrote the current version');
  assert((await loadPrice(other))[0].price===33,'Another organization changed');
  await Promise.all([replacePrice(org,items(512,10,'a'),'a.xlsx'),replacePrice(org,items(512,20,'b'),'b.xlsx')]);
  const [mixed]=await sql`select count(*)::int as n,count(distinct left(code,1))::int as prefixes from price_items where org_id=${org}`;
  assert(mixed.n===512 && mixed.prefixes===1,'Concurrent uploads mixed rows');
  console.log('Concurrent upload/restore serialization: PASS');

  // Populate enough versions to exercise pagination and fractional timestamps.
  for(let i=0;i<22;i++) await replacePrice(org,items(1,i+1),'page-'+i+'.xlsx');
  const allIds=new Set<string>(); let cursor: string|null=null; let pages=0;
  do {
    const batch=await listPriceVersions(org,cursor);pages++;
    for(const v of batch.versions){assert(!allIds.has(v.id),'Duplicate pagination entry');allIds.add(v.id);}
    cursor=batch.nextCursor;
  } while(cursor);
  const [count]=await sql`select count(*)::int as n from price_versions where org_id=${org}`;
  assert(allIds.size===count.n && pages>1,'Pagination lost snapshots');
  console.log('Paginated history: PASS ('+allIds.size+' versions)');
  // Older app versions can still update metadata during a rolling deployment.
  await sql`update price_meta set file_name='legacy-writer.xlsx',uploaded_at=now() where org_id=${org}`;
  const [legacyMeta]=await sql`select active_version_id from price_meta where org_id=${org}`;
  assert(legacyMeta.active_version_id===null,'Legacy writer left a stale active marker');
  await replacePrice(org,items(1,42),'after-legacy.xlsx');
  const [baselineCount]=await sql`select count(*)::int as n from price_versions where org_id=${org} and source='baseline'`;
  assert(baselineCount.n===2,'Legacy replacement was not preserved');
  console.log('Legacy writer compatibility: PASS');
} finally {
  await sql.transaction([
    sql`delete from price_items where org_id in (${org},${other})`,
    sql`delete from price_meta where org_id in (${org},${other})`,
    sql`delete from price_versions where org_id in (${org},${other})`,
    sql`delete from organization where id in (${org},${other})`,
  ]);
}
