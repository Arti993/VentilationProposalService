import { z } from "zod";
import { getActor } from "@/lib/auth/guard";
import { clientKey, consume } from "@/lib/limits/usage";
import { extractDictatedEstimate } from "@/lib/voice/estimate";
import { withLocalizedResponse } from "@shared/i18n/api";
export const runtime = "nodejs";
export const maxDuration = 40;
const input = z
  .object({ transcript: z.string().trim().min(3).max(2000) })
  .strict();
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
      "Для голосового ввода войдите в аккаунт или начните расчёт без регистрации.",
      401,
    );
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return error("Не удалось прочитать текст диктовки.", 415);
  let transcript: string;
  try {
    if (Number(req.headers.get("content-length")) > 12000)
      return error(
        "Диктовка слишком длинная. Сократите текст до 2000 символов.",
        413,
      );
    const reader = req.body?.getReader();
    if (!reader) return error("Не удалось прочитать текст диктовки.", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 12000) {
        await reader.cancel();
        return error(
          "Диктовка слишком длинная. Сократите текст до 2000 символов.",
          413,
        );
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    transcript = input.parse(
      JSON.parse(new TextDecoder().decode(bytes)),
    ).transcript;
  } catch {
    return error("Проверьте текст диктовки: от 3 до 2000 символов.", 400);
  }
  for (const key of [
    "voice:estimate:ip:" + clientKey(req),
    "voice:estimate:user:" + actor.userId,
  ]) {
    const limit = await consume({ action: "voice", key });
    if (limit.remaining < 0)
      return error("Разбор диктовки временно недоступен.", 503);
    if (!limit.allowed)
      return error("Достигнут лимит разбора диктовок. Попробуйте позже.", 429);
  }
  try {
    const preview = await extractDictatedEstimate(transcript, req.signal);
    if (!preview.rows.length)
      return error(
        "Не удалось найти позиции сметы. Назовите оборудование, размеры и количество.",
        422,
      );
    return Response.json(
      { ok: true, ...preview },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return error(
      "Не удалось сформировать список оборудования. Проверьте текст и повторите попытку.",
      502,
    );
  }
}
export const POST = withLocalizedResponse(handlePOST);
