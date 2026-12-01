"use client";
import { useEffect, useRef, useState, useId } from "react";
import { Mic, Square, Loader2, X } from "lucide-react";
import { useT } from "@shared/i18n/useT";
import {
  VoiceCapture,
  voiceSupported,
  type VoicePhase,
} from "../lib/voiceCapture";
export function VoiceInput({
  disabled,
  onText,
  onError,
  onBusy,
  authorize,
  intent = "question",
}: {
  disabled: boolean;
  authorize: () => Promise<boolean>;
  intent?: "question" | "estimate";
  onText: (text: string) => void;
  onError: (text: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const descriptionId = useId();
  const t = useT();
  const [supported, setSupported] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [seconds, setSeconds] = useState(0);
  const callbacks = useRef({ onText, onError, onBusy, authorize });
  callbacks.current = { onText, onError, onBusy, authorize };
  const capture = useRef<VoiceCapture | null>(null);
  useEffect(() => {
    setSupported(voiceSupported());
    const voice = new VoiceCapture({
      authorize: () => callbacks.current.authorize(),
      state: (state, time) => {
        setPhase(state);
        setSeconds(time);
        callbacks.current.onBusy(state !== "idle");
      },
      result: (text) => callbacks.current.onText(text),
      error: (text) => callbacks.current.onError(text),
    });
    capture.current = voice;
    return () => {
      voice.cancel();
      capture.current = null;
    };
  }, []);
  useEffect(() => {
    if (disabled) capture.current?.cancel();
  }, [disabled]);
  const active = phase !== "idle";
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        disabled={
          disabled ||
          !supported ||
          phase === "preparing" ||
          phase === "transcribing"
        }
        onClick={() => {
          if (phase === "recording") capture.current?.stop();
          else {
            onError("");
            void capture.current?.start();
          }
        }}
        aria-label={t(
          phase === "recording"
            ? "Завершить запись"
            : intent === "estimate"
              ? "Надиктовать смету"
              : "Надиктовать вопрос",
        )}
        aria-pressed={phase === "recording"}
        aria-describedby={descriptionId}
        title={t(
          !supported
            ? "Голосовой ввод недоступен в этом браузере"
            : phase === "recording"
              ? "Завершить запись"
              : intent === "estimate"
                ? "Надиктовать смету"
                : "Надиктовать вопрос",
        )}
        className={`inline-flex ${intent === "estimate" ? "h-12 w-12" : "h-10 w-10"} items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${active ? "border-rose-200 bg-rose-50 text-rose-600" : "border-slate-200 text-slate-500 hover:bg-slate-100"}`}
      >
        {phase === "recording" ? (
          <Square className="h-4 w-4" fill="currentColor" aria-hidden />
        ) : phase === "preparing" || phase === "transcribing" ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Mic className="h-4 w-4" aria-hidden />
        )}
      </button>
      <span id={descriptionId} className="sr-only">
        {t(
          supported
            ? intent === "estimate"
              ? "После распознавания проверьте позиции и подтвердите расчёт."
              : "После распознавания вопрос отправится ассистенту автоматически."
            : "Голосовой ввод недоступен в этом браузере",
        )}
      </span>
      {active && (
        <div
          className={`absolute right-0 z-20 w-64 max-w-[80vw] rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg ${intent === "estimate" ? "top-full mt-3" : "bottom-full mb-3"}`}
        >
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-sm font-medium text-slate-800">
              {t(
                phase === "recording"
                  ? "Говорите…"
                  : phase === "transcribing"
                    ? "Распознаём речь…"
                    : "Подготовка записи…",
              )}
              {phase === "recording" && (
                <span className="ml-2 text-xs tabular-nums text-rose-600">
                  {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, "0")}
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => capture.current?.cancel()}
              aria-label={t("Отменить голосовой ввод")}
              className="rounded p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            {t(
              intent === "estimate"
                ? "До 1 минуты. Аудио передаётся в Polza.ai. Перед расчётом проверьте позиции."
                : "До 1 минуты. После распознавания вопрос отправится автоматически.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
