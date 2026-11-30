import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(()=>({ actor: {userId:"u",orgId:"org-a",isAnonymous:false} as {userId:string;orgId:string;isAnonymous:boolean}|null,
  list:vi.fn(),restore:vi.fn(), index:vi.fn() }));
vi.mock("@/lib/auth/guard",()=>({getActor:async()=>mock.actor}));
vi.mock("@/db/repositories/priceVersions",()=>({listPriceVersions:mock.list,restorePriceVersion:mock.restore}));
vi.mock("@/db/repositories/priceIndex",()=>({indexPriceInBackground:mock.index}));
vi.mock("@vercel/functions",()=>({waitUntil:vi.fn()}));
import { GET, POST } from "./route";
const id="438c8466-63a5-4c50-b56c-8d5288d31a03";
const req=(body:unknown,origin="https://app.example")=>new Request("https://app.example/api/price/history",{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
beforeEach(()=>{vi.clearAllMocks();mock.actor={userId:"u",orgId:"org-a",isAnonymous:false};mock.list.mockResolvedValue({versions:[],activeVersionId:id,nextCursor:null});mock.restore.mockResolvedValue({fileName:"price.xlsx",inserted:2,uploadedAt:"2026-11-30T10:00:00Z",versionId:id});mock.index.mockResolvedValue({indexed:0,pending:0});});
it("denies history and restore to signed-out/demo/anonymous users",async()=>{
 for(const actor of [null,{userId:"u",orgId:"org_demo",isAnonymous:false},{userId:"u",orgId:"org-a",isAnonymous:true},{userId:"u",orgId:"",isAnonymous:false}]){
  mock.actor=actor;
  expect((await GET(new Request("https://app.example/api/price/history"))).status).toBe(401);
  expect((await POST(req({versionId:id,expectedVersionId:null}))).status).toBe(401);
 }
 expect(mock.list).not.toHaveBeenCalled();expect(mock.restore).not.toHaveBeenCalled();
});
it("takes tenant from the session and prevents caching history",async()=>{
 const res=await GET(new Request("https://app.example/api/price/history?orgId=foreign"));
 expect(mock.list).toHaveBeenCalledWith("org-a",null);expect(res.headers.get("cache-control")).toContain("no-store");
 expect((await GET(new Request("https://app.example/api/price/history?cursor=bad"))).status).toBe(400);
});
it("requires same-origin restore and valid version/expected IDs",async()=>{
 expect((await POST(req({versionId:id,expectedVersionId:null},"https://other.example"))).status).toBe(403);
 for(const body of [null,{}, {versionId:id}, {versionId:"bad",expectedVersionId:null},{versionId:id,expectedVersionId:"bad"}])expect((await POST(req(body))).status).toBe(400);
 expect(mock.restore).not.toHaveBeenCalled();
});
it("restores server-side snapshot for the session organization, then schedules indexing",async()=>{
 const res=await POST(req({versionId:id,expectedVersionId:null,orgId:"foreign",items:[{price:1}]}));
 expect(res.status).toBe(200);expect(mock.restore).toHaveBeenCalledWith("org-a",id,null);expect(mock.index).toHaveBeenCalledWith("org-a");
});
it("returns 404 for missing/foreign versions and 409 for a stale current version",async()=>{
 for(const [code,status] of [["P0002",404],["P0001",409]] as const){mock.restore.mockRejectedValueOnce({code});expect((await POST(req({versionId:id,expectedVersionId:id}))).status).toBe(status);}
 expect(mock.index).not.toHaveBeenCalled();
});
