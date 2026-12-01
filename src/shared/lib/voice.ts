export const VOICE_RATE = 16000;
export const VOICE_SECONDS = 60;
export const VOICE_BYTES = 44 + VOICE_RATE * VOICE_SECONDS * 2;
export function encodeVoice(samples: Float32Array): Uint8Array {
  const count = Math.min(samples.length, VOICE_RATE * VOICE_SECONDS);
  const bytes = new Uint8Array(44 + count * 2),
    view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++)
      view.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, VOICE_RATE, true);
  view.setUint32(28, VOICE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, value < 0 ? value * 32768 : value * 32767, true);
  }
  return bytes;
}
/** Fixed PCM layout bounds provider-billed duration even for a forged client. */
export function validateVoice(bytes: Uint8Array): void {
  if (bytes.length < 44 + VOICE_RATE * 2 || bytes.length > VOICE_BYTES)
    throw new Error("Запишите вопрос длительностью от 1 до 60 секунд.");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (at: number, size: number) =>
    String.fromCharCode(...bytes.slice(at, at + size));
  if (
    text(0, 4) !== "RIFF" ||
    text(8, 4) !== "WAVE" ||
    text(12, 4) !== "fmt " ||
    text(36, 4) !== "data" ||
    v.getUint32(16, true) !== 16 ||
    v.getUint16(20, true) !== 1 ||
    v.getUint16(22, true) !== 1 ||
    v.getUint32(24, true) !== VOICE_RATE ||
    v.getUint32(28, true) !== VOICE_RATE * 2 ||
    v.getUint16(32, true) !== 2 ||
    v.getUint16(34, true) !== 16 ||
    v.getUint32(4, true) !== bytes.length - 8 ||
    v.getUint32(40, true) !== bytes.length - 44 ||
    (bytes.length - 44) % 2 !== 0
  )
    throw new Error(
      "Не удалось прочитать запись. Попробуйте записать вопрос ещё раз.",
    );
  let audible = false;
  for (let i = 44; i < bytes.length; i += 2) {
    if (Math.abs(v.getInt16(i, true)) > 4) {
      audible = true;
      break;
    }
  }
  if (!audible) throw new Error("Речь не обнаружена. Попробуйте ещё раз.");
}
