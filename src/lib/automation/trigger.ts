type Delivery = {ok:false;error:string} | {ok:true;invocation:{type:string;trigger:{name:string}}};
/** Neon strips client x-neon-* headers; the official parser verifies trigger provenance. */
export function createMonitorHandler(parse:(request:Request)=>Promise<Delivery>, run:()=>Promise<string>) {
 return async (request:Request):Promise<Response> => {
  if(new URL(request.url).pathname!=="/cron")return new Response("Not found",{status:404});
  if(request.method!=="POST")return new Response("Method not allowed",{status:405,headers:{Allow:"POST"}});
  const parsed=await parse(request);
  if(!parsed.ok)return new Response("Unauthorized",{status:401});
  if(parsed.invocation.type!=="schedule"||parsed.invocation.trigger.name!=="n8n-monitor")return new Response("Forbidden",{status:403});
  try {
   const state=await run();
   console.log("Automation monitor:",state);
   return Response.json({ok:true,state});
  }catch {
   console.error("Automation monitor failed; check database and Telegram connectivity. No delivery acknowledgement was recorded.");
   return Response.json({ok:false},{status:503});
  }
 };
}
