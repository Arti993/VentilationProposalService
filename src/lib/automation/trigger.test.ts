import {describe,it,expect,vi} from "vitest";
import {createMonitorHandler} from "./trigger";
const valid={ok:true as const,invocation:{type:"schedule",trigger:{name:"n8n-monitor"}}};
describe("independent monitor trigger",()=>{
 it("does not run without verified trigger provenance",async()=>{
  const run=vi.fn();const handler=createMonitorHandler(async()=>({ok:false,error:"missing_header"}),run);
  expect((await handler(new Request("https://monitor/cron",{method:"POST"}))).status).toBe(401);expect(run).not.toHaveBeenCalled();
 });
 it("rejects other paths, methods, trigger names and storage events before database access",async()=>{
  const run=vi.fn();const handler=createMonitorHandler(async()=>valid,run);
  expect((await handler(new Request("https://monitor/other",{method:"POST"}))).status).toBe(404);
  expect((await handler(new Request("https://monitor/cron"))).status).toBe(405);
  for(const invocation of [{type:"schedule",trigger:{name:"other"}},{type:"storage_object_created",trigger:{name:"n8n-monitor"}}]){
   const denied=createMonitorHandler(async()=>({ok:true,invocation}),run);
   expect((await denied(new Request("https://monitor/cron",{method:"POST"}))).status).toBe(403);
  }expect(run).not.toHaveBeenCalled();
 });
 it("runs a verified schedule using shared deduplication",async()=>{
  const run=vi.fn().mockResolvedValue("unchanged");const handler=createMonitorHandler(async()=>valid,run);
  const response=await handler(new Request("https://monitor/cron",{method:"POST"}));expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true,state:"unchanged"});expect(run).toHaveBeenCalledTimes(1);
 });
 it("returns retryable failure without leaking connection credentials",async()=>{
  const log=vi.spyOn(console,"error").mockImplementation(()=>{});
  try {const handler=createMonitorHandler(async()=>valid,async()=>{throw new Error("secret");});const response=await handler(new Request("https://monitor/cron",{method:"POST"}));expect(response.status).toBe(503);expect(await response.text()).not.toContain("secret");expect(log.mock.calls.flat().join()).not.toContain("secret");}finally{log.mockRestore();}
 });
});
