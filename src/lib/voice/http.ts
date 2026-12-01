import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
/** Audio uploads bypass framework fetch instrumentation and stale pooled connections. */
export function postAudio(url:string, options:{headers:Record<string,string>;body:Uint8Array;signal:AbortSignal}):Promise<Response> {
 return new Promise((resolve,reject)=>{
  const endpoint=new URL(url);
  const request=endpoint.protocol==="https:"?httpsRequest:endpoint.protocol==="http:"?httpRequest:null;
  if(!request){reject(new Error("Unsupported transcription protocol"));return;}
  const outgoing=request(endpoint,{method:"POST",headers:options.headers,signal:options.signal,agent:false},incoming=>{
   const chunks:Buffer[]=[];let size=0;
   incoming.on("data",(chunk:Buffer)=>{
    size+=chunk.length;
    if(size>1024*1024){incoming.destroy(new Error("Transcription response too large"));return;}
    chunks.push(chunk);
   });
   incoming.on("error",reject);
   incoming.on("aborted",()=>reject(new Error("Transcription response interrupted")));
   incoming.on("end",()=>{
    const status=incoming.statusCode??502;
    resolve(new Response([204,205,304].includes(status)?null:Buffer.concat(chunks),{status,headers:{"Content-Type":String(incoming.headers["content-type"]??"application/json")}}));
   });
  });
  outgoing.on("error",reject);
  outgoing.end(Buffer.from(options.body));
 });
}
