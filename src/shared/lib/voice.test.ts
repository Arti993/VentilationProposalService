import { expect, it } from "vitest";
import { encodeVoice, validateVoice, VOICE_RATE, VOICE_BYTES } from "./voice";
const samples = (seconds = 1) =>
  new Float32Array(VOICE_RATE * seconds).fill(0.1);
it("creates a bounded mono PCM recording", () => {
  const wav = encodeVoice(samples(61));
  expect(wav.length).toBe(VOICE_BYTES);
  expect(() => validateVoice(wav)).not.toThrow();
});
it("rejects silence, short clips and oversize uploads", () => {
  expect(() =>
    validateVoice(encodeVoice(new Float32Array(VOICE_RATE))),
  ).toThrow("Речь");
  expect(() => validateVoice(encodeVoice(samples(0.5)))).toThrow();
  expect(() => validateVoice(new Uint8Array(VOICE_BYTES + 1))).toThrow();
});
it("rejects forged duration, hidden extra chunks and invalid encodings", () => {
  for (const offset of [4, 16, 20, 22, 24, 28, 32, 34, 36, 40]) {
    const wav = encodeVoice(samples());
    wav[offset] = wav[offset]! ^ 255;
    expect(() => validateVoice(wav)).toThrow();
  }
  const wav = encodeVoice(samples());
  const padded = new Uint8Array(wav.length + 8);
  padded.set(wav);
  expect(() => validateVoice(padded)).toThrow();
});
