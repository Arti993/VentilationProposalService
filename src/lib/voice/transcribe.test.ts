import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
vi.mock("./http.ts",()=>({postAudio:(url:string,options:RequestInit)=>fetch(url,options)}));
import {transcribe,TranscriptionError} from "./transcribe";
const bytes=new Uint8Array([0,1,2,255]);
beforeEach(()=>{vi.stubEnv("POLZA_API_KEY","synthetic-test-secret");vi.stubEnv("POLZA_BASE_URL","https://provider.test/v1");vi.stubEnv("STT_MODEL","");});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.useRealTimers();vi.restoreAllMocks();});
describe("transcription transport",()=>{
 it("sends exact replayable multipart bytes with the correct length and model",async()=>{
  const fetcher=vi.fn().mockResolvedValue(Response.json({text:"  Воздуховод 315  "}));vi.stubGlobal("fetch",fetcher);
  expect(await transcribe(bytes,new AbortController().signal)).toBe("Воздуховод 315");
  const [url,options]=fetcher.mock.calls[0];expect(url).toBe("https://provider.test/v1/audio/transcriptions");
  expect(options.headers["Content-Length"]).toBe(String(options.body.byteLength));
  const form=await new Response(options.body,{headers:{"Content-Type":options.headers["Content-Type"]}}).formData();
  expect(form.get("model")).toBe("openai/whisper-large-v3-turbo");expect(new Uint8Array(await (form.get("file") as File).arrayBuffer())).toEqual(bytes);
 });
 it.each([429,502,503])("retries a transient HTTP %i with identical audio",async status=>{
  vi.spyOn(console,"warn").mockImplementation(()=>{});
  const fetcher=vi.fn().mockResolvedValueOnce(new Response("provider-secret",{status})).mockResolvedValueOnce(Response.json({text:"Смета"}));vi.stubGlobal("fetch",fetcher);
  expect(await transcribe(bytes,new AbortController().signal)).toBe("Смета");expect(fetcher).toHaveBeenCalledTimes(2);expect(fetcher.mock.calls[0][1].body).toEqual(fetcher.mock.calls[1][1].body);
 });
 it("retries a dropped connection once without logging credentials",async()=>{
  const log=vi.spyOn(console,"warn").mockImplementation(()=>{});
  const fetcher=vi.fn().mockRejectedValueOnce(new TypeError("synthetic-test-secret")).mockResolvedValueOnce(Response.json({text:"Смета"}));vi.stubGlobal("fetch",fetcher);
  expect(await transcribe(bytes,new AbortController().signal)).toBe("Смета");expect(JSON.stringify(log.mock.calls)).not.toContain("synthetic-test-secret");
 });
 it("does not retry authentication failures and hides the provider response",async()=>{
  vi.spyOn(console,"warn").mockImplementation(()=>{});const fetcher=vi.fn().mockResolvedValue(new Response("provider-secret",{status:401}));vi.stubGlobal("fetch",fetcher);
  const error=await transcribe(bytes,new AbortController().signal).catch(e=>e);expect(error).toBeInstanceOf(TranscriptionError);expect(error.reason).toBe("provider");expect(error.status).toBe(401);expect(error.message).not.toContain("provider-secret");expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it("stops after two failed attempts",async()=>{
  vi.spyOn(console,"warn").mockImplementation(()=>{});const fetcher=vi.fn().mockResolvedValue(new Response(null,{status:503}));vi.stubGlobal("fetch",fetcher);
  await expect(transcribe(bytes,new AbortController().signal)).rejects.toMatchObject({reason:"provider",status:503});expect(fetcher).toHaveBeenCalledTimes(2);
 });
 it("does not retry after cancellation",async()=>{
  const controller=new AbortController();const fetcher=vi.fn().mockImplementation(()=>{controller.abort();throw new Error("cancelled");});vi.stubGlobal("fetch",fetcher);
  await expect(transcribe(bytes,controller.signal)).rejects.toThrow("cancelled");expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it("reports malformed provider responses separately",async()=>{
  vi.spyOn(console,"warn").mockImplementation(()=>{});const fetcher=vi.fn().mockResolvedValue(Response.json({unexpected:"secret"}));vi.stubGlobal("fetch",fetcher);
  await expect(transcribe(bytes,new AbortController().signal)).rejects.toMatchObject({reason:"response"});expect(fetcher).toHaveBeenCalledTimes(1);
 });
});
