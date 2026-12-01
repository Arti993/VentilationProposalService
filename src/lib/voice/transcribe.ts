import { postAudio } from "./http.ts";
export type TranscriptionFailure = "configuration" | "network" | "timeout" | "provider" | "response";
export class TranscriptionError extends Error {
  readonly reason: TranscriptionFailure;
  readonly status?: number;
  constructor(reason: TranscriptionFailure, status?: number) {
    super("Не удалось распознать речь. Попробуйте ещё раз.");
    this.name = "TranscriptionError"; this.reason=reason; this.status=status;
  }
}
const ATTEMPT_TIMEOUT = 20000;
/** Fixed multipart bytes make the upload length explicit and each bounded retry replayable. */
export async function transcribe(bytes: Uint8Array, signal: AbortSignal): Promise<string> {
  const key = process.env.POLZA_API_KEY?.trim();
  if (!key) throw new TranscriptionError("configuration");
  const endpoint = (process.env.POLZA_BASE_URL ?? "https://polza.ai/api/v1").trim().replace(/\/$/, "") + "/audio/transcriptions";
  const form = new FormData();
  form.append("model", process.env.STT_MODEL?.trim() || "openai/whisper-large-v3-turbo");
  form.append("file", new Blob([new Uint8Array(bytes)], {type:"audio/wav"}), "recording.wav");
  const multipart = new Request(endpoint, {method:"POST",body:form});
  const body = new Uint8Array(await multipart.arrayBuffer());
  for (let attempt=1; attempt<=2; attempt++) {
    signal.throwIfAborted();
    const timeout = AbortSignal.timeout(ATTEMPT_TIMEOUT);
    const started = Date.now();
    try {
      const response = await postAudio(endpoint, {
        headers:{Authorization:`Bearer ${key}`, "Content-Type":multipart.headers.get("content-type")!, "Content-Length":String(body.byteLength)},
        body:new Uint8Array(body),
        signal:AbortSignal.any([signal,timeout]),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new TranscriptionError("provider",response.status);
      }
      let data:unknown;
      try {data=await response.json();}catch (error) {if(timeout.aborted)throw new TranscriptionError("timeout");if(error instanceof SyntaxError)throw new TranscriptionError("response");throw error;}
      if(typeof data!=="object"||data===null||!("text" in data)||typeof data.text!=="string")throw new TranscriptionError("response");
      return data.text.trim();
    }catch(error) {
      if(signal.aborted)throw error;
      const failure=error instanceof TranscriptionError?error:new TranscriptionError(timeout.aborted?"timeout":"network");
      const retryable=failure.reason==="network"||failure.reason==="timeout"||(failure.reason==="provider"&&(failure.status===408||failure.status===429||(failure.status??0)>=500));
      console.warn("[voice/transcribe]",{reason:failure.reason,status:failure.status,attempt,elapsedMs:Date.now()-started,audioBytes:bytes.byteLength,retry:retryable&&attempt===1});
      if(!retryable||attempt===2)throw failure;
    }
  }
  throw new TranscriptionError("network");
}
