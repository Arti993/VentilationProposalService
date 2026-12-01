import { encodeVoice, VOICE_RATE, VOICE_SECONDS } from "@shared/lib/voice";
export type VoicePhase = "idle" | "preparing" | "recording" | "transcribing";
export interface VoiceCallbacks {
  state: (phase: VoicePhase, seconds: number) => void;
  result: (text: string) => void;
  error: (message: string) => void;
  authorize: () => Promise<boolean>;
}
export function voiceSupported() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined" &&
    !!window.AudioContext &&
    !!window.OfflineAudioContext
  );
}
export async function voiceWav(blob: Blob): Promise<Uint8Array> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const seconds = Math.min(decoded.duration, VOICE_SECONDS);
    if (seconds < 1)
      throw new Error("Запишите вопрос длительностью от 1 до 60 секунд.");
    const offline = new OfflineAudioContext(
      1,
      Math.floor(seconds * VOICE_RATE),
      VOICE_RATE,
    );
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0, 0, seconds);
    return encodeVoice((await offline.startRendering()).getChannelData(0));
  } finally {
    await context.close();
  }
}
export class VoiceCapture {
  private generation = 0;
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private tick: ReturnType<typeof setInterval> | undefined;
  private request: AbortController | null = null;
  constructor(private callbacks: VoiceCallbacks) {}
  private clear() {
    clearTimeout(this.timeout);
    clearInterval(this.tick);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }
  cancel() {
    this.generation++;
    this.request?.abort();
    this.request = null;
    this.clear();
    if (this.recorder) {
      this.recorder.onstop = null;
      this.recorder.ondataavailable = null;
      this.recorder.onerror = null;
      this.recorder.onstart = null;
      try {
        if (this.recorder.state !== "inactive") this.recorder.stop();
      } catch {}
      this.recorder = null;
    }
    this.callbacks.state("idle", 0);
  }
  stop() {
    if (this.recorder?.state === "recording") {
      this.callbacks.state("transcribing", 0);
      clearTimeout(this.timeout);
      clearInterval(this.tick);
      this.recorder.stop();
    }
  }
  async start() {
    this.cancel();
    const generation = this.generation;
    this.callbacks.state("preparing", 0);
    try {
      if (!(await this.callbacks.authorize()))
        throw new Error(
          "Для голосового ввода войдите в аккаунт или откройте демонстрационную смету.",
        );
      if (generation !== this.generation) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(
        stream,
        mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined,
      );
      this.recorder = recorder;
      const chunks: Blob[] = [];
      let size = 0;
      recorder.ondataavailable = (event) => {
        if (generation !== this.generation) return;
        size += event.data.size;
        if (size > 4 * 1024 * 1024) {
          this.cancel();
          this.callbacks.error(
            "Запись слишком большая. Запишите более короткий вопрос.",
          );
          return;
        }
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstart = () => {
        if (generation !== this.generation) return;
        let seconds = 0;
        this.callbacks.state("recording", 0);
        this.tick = setInterval(
          () => this.callbacks.state("recording", ++seconds),
          1000,
        );
        this.timeout = setTimeout(() => this.stop(), VOICE_SECONDS * 1000);
      };
      recorder.onerror = () => {
        if (generation === this.generation) {
          this.cancel();
          this.callbacks.error(
            "Не удалось записать голос. Проверьте микрофон и попробуйте ещё раз.",
          );
        }
      };
      recorder.onstop = () => {
        if (generation !== this.generation) return;
        this.clear();
        this.callbacks.state("transcribing", 0);
        void this.finish(
          new Blob(chunks, { type: recorder.mimeType }),
          generation,
        );
      };
      recorder.start(1000);
    } catch (error) {
      if (generation !== this.generation) return;
      this.cancel();
      const name = (error as Error).name;
      this.callbacks.error(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Разрешите доступ к микрофону в настройках браузера."
          : name === "NotFoundError"
            ? "Микрофон не найден. Подключите микрофон и попробуйте ещё раз."
            : error instanceof Error &&
                error.message.startsWith("Для голосового")
              ? error.message
              : "Не удалось записать голос. Проверьте микрофон и попробуйте ещё раз.",
      );
    }
  }
  private async finish(blob: Blob, generation: number) {
    try {
      const bytes = await voiceWav(blob);
      if (generation !== this.generation) return;
      const controller = new AbortController();
      this.request = controller;
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: new Blob([new Uint8Array(bytes)]),
        signal: controller.signal,
      });
      const data = await response.json();
      if (generation !== this.generation) return;
      if (!response.ok || data.ok !== true || typeof data.text !== "string")
        throw new Error(
          data.error ?? "Не удалось распознать речь. Попробуйте ещё раз.",
        );
      this.callbacks.result(data.text);
    } catch (error) {
      if (generation === this.generation)
        this.callbacks.error(
          error instanceof Error &&
            !(error instanceof TypeError) &&
            !(error instanceof SyntaxError)
            ? error.message
            : "Не удалось распознать речь. Попробуйте ещё раз.",
        );
    } finally {
      if (generation === this.generation) {
        this.request = null;
        this.recorder = null;
        this.callbacks.state("idle", 0);
      }
    }
  }
}
