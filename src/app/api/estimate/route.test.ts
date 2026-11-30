import { beforeEach, expect, it, vi } from "vitest";
const m=vi.hoisted(()=>({org:"org-a",queue:vi.fn(),match:vi.fn(),save:vi.fn(),rows:[{name:"Воздуховод 315",qty:1,lineNo:1}]}));
vi.mock("@/lib/auth/guard",()=>({getActor:async()=>({userId:"u",orgId:m.org}),viewerOrganization:(a:{orgId:string})=>a.orgId}));
vi.mock("@/lib/limits/usage",()=>({clientKey:()=>"test",consume:async()=>({allowed:true,headers:{}}),pruneOldCounters:vi.fn()}));
vi.mock("@/lib/estimate/parse.ts",()=>({parseEstimateText:()=>m.rows}));
vi.mock("@/lib/estimate/binary.ts",()=>({ALLOWED_EXTENSIONS:[".txt"],formatOf:()=>"text",parseExcel:vi.fn(),parseWord:vi.fn()}));
vi.mock("@/lib/estimate/prepare",()=>({prepareEstimateRows:async(r:unknown)=>r}));
vi.mock("@/lib/estimate/queue",()=>({queueEstimate:m.queue}));
vi.mock("@/lib/matcher/hybrid.ts",()=>({processRows:m.match}));
vi.mock("../_lib/price",()=>({getPrice:async()=>[]}));
vi.mock("../_lib/sessionStore",()=>({createSessionId:()=>"sync-id",saveSession:m.save}));
import { POST } from "./route";
const key="438c8466-63a5-4c50-b56c-8d5288d31a03";
function request(async=true,id=key){const form=new FormData();form.append("file",new File(["Воздуховод 315 | 1"],"test.txt"));return new Request("https://app.example/api/estimate",{method:"POST",body:form,headers:async?{prefer:"respond-async","idempotency-key":id}:{}});}
beforeEach(()=>{vi.clearAllMocks();m.org="org-a";m.rows=[{name:"Воздуховод 315",qty:1,lineNo:1}];m.queue.mockResolvedValue({id:"job-id",status:"queued"});m.match.mockResolvedValue([]);});
it("queues authenticated async uploads before matching and ignores browser tenant fields",async()=>{
 const response=await POST(request());expect(response.status).toBe(202);
 expect(m.queue).toHaveBeenCalledWith("test.txt",m.rows,{orgId:"org-a",userId:"u"},key,"ru");
 expect(m.match).not.toHaveBeenCalled();expect(m.save).not.toHaveBeenCalled();
 expect(response.headers.get("cache-control")).toContain("no-store");
});
it("preserves synchronous responses for legacy clients and demo organizations",async()=>{
 expect((await POST(request(false))).status).toBe(200);expect(m.queue).not.toHaveBeenCalled();
 m.org="org_demo";expect((await POST(request())).status).toBe(200);expect(m.queue).not.toHaveBeenCalled();expect(m.save).toHaveBeenCalledTimes(2);
});
it("rejects invalid request IDs, oversized estimates and a full organization queue",async()=>{
 expect((await POST(request(true,"invalid"))).status).toBe(400);expect(m.queue).not.toHaveBeenCalled();
 m.queue.mockRejectedValue({code:"P0001"});expect((await POST(request())).status).toBe(429);
 m.rows=Array.from({length:5001},()=>({name:"Деталь",qty:1,lineNo:1}));expect((await POST(request())).status).toBe(422);
});
