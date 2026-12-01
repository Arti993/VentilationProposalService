import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { VoiceCapture } from "./voiceCapture";
let last: FakeRecorder;
class FakeRecorder {
  static isTypeSupported() {
    return true;
  }
  state = "inactive";
  mimeType = "audio/webm";
  onstart: (() => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  constructor() {
    last = this;
  }
  start() {
    this.state = "recording";
    this.onstart?.();
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio"]) });
    this.onstop?.();
  }
}
const stopped = vi.fn();
const getUserMedia = vi.fn();
function capture(authorize = async () => true) {
  const state = vi.fn(),
    result = vi.fn(),
    error = vi.fn();
  return {
    voice: new VoiceCapture({ authorize, state, result, error }),
    state,
    result,
    error,
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: stopped }] });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ ok: true, text: "Question" })),
  );
  vi.stubGlobal(
    "AudioContext",
    class {
      async decodeAudioData() {
        return { duration: 1 };
      }
      async close() {}
    },
  );
  vi.stubGlobal(
    "OfflineAudioContext",
    class {
      destination = {};
      createBufferSource() {
        return { connect() {}, start() {} };
      }
      async startRendering() {
        return { getChannelData: () => new Float32Array(16000).fill(0.2) };
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("stops the microphone before transcription and returns only a draft", async () => {
  const c = capture();
  await c.voice.start();
  expect(c.state).toHaveBeenLastCalledWith("recording", 0);
  c.voice.stop();
  expect(stopped).toHaveBeenCalled();
  await vi.waitFor(() => expect(c.result).toHaveBeenCalledWith("Question"));
  expect(c.state).toHaveBeenLastCalledWith("idle", 0);
  c.voice.cancel();
});
it("releases a microphone that arrives after cancellation", async () => {
  let resolve!: (stream: any) => void;
  getUserMedia.mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const c = capture();
  const starting = c.voice.start();
  await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled());
  c.voice.cancel();
  resolve({ getTracks: () => [{ stop: stopped }] });
  await starting;
  expect(stopped).toHaveBeenCalled();
  expect(c.result).not.toHaveBeenCalled();
});
it("cancels recording without uploading audio", async () => {
  const c = capture();
  await c.voice.start();
  c.voice.cancel();
  expect(last.state).toBe("inactive");
  expect(stopped).toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
it("handles denied permissions and preserves the text draft", async () => {
  getUserMedia.mockRejectedValue(
    Object.assign(new Error(), { name: "NotAllowedError" }),
  );
  const c = capture();
  await c.voice.start();
  expect(c.error).toHaveBeenCalledWith(
    "Разрешите доступ к микрофону в настройках браузера.",
  );
  expect(c.result).not.toHaveBeenCalled();
});
it("does not request the microphone before authentication", async () => {
  const c = capture(async () => false);
  await c.voice.start();
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(c.error).toHaveBeenCalled();
});
it("automatically finishes after one minute", async () => {
  vi.useFakeTimers();
  const c = capture();
  await c.voice.start();
  await vi.advanceTimersByTimeAsync(60000);
  expect(stopped).toHaveBeenCalled();
  c.voice.cancel();
});

it("ignores a transcription that finishes after cancellation", async () => {
  let resolve!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    ),
  );
  const c = capture();
  await c.voice.start();
  c.voice.stop();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  c.voice.cancel();
  resolve(Response.json({ ok: true, text: "late result" }));
  await Promise.resolve();
  await Promise.resolve();
  expect(c.result).not.toHaveBeenCalled();
});
