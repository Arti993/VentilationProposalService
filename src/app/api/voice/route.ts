import { getActor } from "@/lib/auth/guard";
import { clientKey, consume } from "@/lib/limits/usage";
import { transcribe, TranscriptionError } from "@/lib/voice/transcribe";
import { VOICE_BYTES, validateVoice } from "@shared/lib/voice";
import { withLocalizedResponse } from "@shared/i18n/api";
export const runtime = "nodejs";
export const maxDuration = 60;
async function handlePOST(req: Request) {
  const error = (message: string, status: number) =>
    Response.json(
      { ok: false, error: message },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return error("Недопустимый источник запроса.", 403);
  const actor = await getActor();
  if (!actor)
    return error(
      "Для голосового ввода войдите в аккаунт или откройте демонстрационную смету.",
      401,
    );
  if (req.headers.get("content-type")?.split(";")[0] !== "audio/wav")
    return error(
      "Не удалось прочитать запись. Попробуйте записать вопрос ещё раз.",
      415,
    );
  if (Number(req.headers.get("content-length")) > VOICE_BYTES)
    return error("Запишите вопрос длительностью от 1 до 60 секунд.", 413);
  for (const key of [
    "voice:ip:" + clientKey(req),
    "voice:user:" + actor.userId,
  ]) {
    const limit = await consume({ action: "voice", key });
    if (limit.remaining < 0)
      return error("Голосовой ввод временно недоступен.", 503);
    if (!limit.allowed)
      return error(
        "Достигнут лимит голосовых сообщений. Попробуйте позже.",
        429,
      );
  }
  try {
    const reader = req.body?.getReader();
    if (!reader) return error("Речь не обнаружена. Попробуйте ещё раз.", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > VOICE_BYTES) {
        await reader.cancel();
        return error("Запишите вопрос длительностью от 1 до 60 секунд.", 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    try {
      validateVoice(bytes);
    } catch (e) {
      return error((e as Error).message, 400);
    }
    const text = await transcribe(bytes, req.signal);
    if (!text) return error("Речь не обнаружена. Попробуйте ещё раз.", 422);
    if (text.length > 2000)
      return error(
        "Вопрос слишком длинный. Запишите более короткое сообщение.",
        422,
      );
    return Response.json(
      { ok: true, text },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (failure) {
    console.error("[api/voice]", {reason:failure instanceof TranscriptionError?failure.reason:req.signal.aborted?"cancelled":"processing",status:failure instanceof TranscriptionError?failure.status:undefined});
    return error("Не удалось распознать речь. Попробуйте ещё раз.", 502);
  }
}
export const POST = withLocalizedResponse(handlePOST);
