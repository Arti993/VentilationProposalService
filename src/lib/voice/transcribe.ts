export async function transcribe(
  bytes: Uint8Array,
  signal: AbortSignal,
): Promise<string> {
  const key = process.env.POLZA_API_KEY;
  if (!key) throw new Error("Голосовой ввод временно недоступен.");
  const form = new FormData();
  form.append(
    "model",
    process.env.STT_MODEL ?? "openai/whisper-large-v3-turbo",
  );
  form.append(
    "file",
    new Blob([new Uint8Array(bytes)], { type: "audio/wav" }),
    "question.wav",
  );
  const response = await fetch(
    (process.env.POLZA_BASE_URL ?? "https://polza.ai/api/v1").replace(
      /\/$/,
      "",
    ) + "/audio/transcriptions",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    },
  );
  if (!response.ok)
    throw new Error("Не удалось распознать речь. Попробуйте ещё раз.");
  const data: unknown = await response.json();
  const text =
    typeof data === "object" &&
    data !== null &&
    "text" in data &&
    typeof data.text === "string"
      ? data.text.trim()
      : "";
  return text;
}
