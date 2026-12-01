"use client";
import { getCurrentUser } from "@features/auth/api/client";
import { VoiceInput } from "./VoiceInput";
import { useT } from "@shared/i18n/useT";
import { TranslatedText } from "@shared/i18n/TranslatedText";


/**
 * Фича: чат с агентом.
 *
 * Агент помнит смету через sessionId: браузер передаёт только ID,
 * данные берутся на сервере. Поэтому подменить цены в запросе нельзя.
 */
import { requestErrorMessage } from "@shared/lib/errors";
import { useCallback, useEffect, useRef, useState } from "react";
import { Send, Loader2, Sparkles, Bot, User, Check } from "lucide-react";
import { cn } from "@shared/lib/cn";
import { askAgent, type ChatStep } from "@shared/api/client";

interface ChatPanelProps {
  sessionId?: string;
  /** Подсказки-вопросы, зависящие от состояния сметы */
  suggestions?: string[];
  /** Вопрос, который нужно задать сразу (например, клик по позиции в таблице) */
  initialQuestion?: string | null;
  /** Вызывается после того, как вопрос задан — чтобы сбросить его в родителе */
  onInitialConsumed?: () => void;
}

/** Простейший рендер: абзацы + **жирный** + таблицы отдельным блоком. */
function renderText(text: string) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, i) => {
    const lines = block.split("\n");

    // Таблица Markdown — рисуем как есть, но моноширинно
    if (lines.some((l) => l.trim().startsWith("|"))) {
      return (
        <pre
          key={i}
          className="my-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs leading-relaxed ring-1 ring-slate-200"
        >
          {<TranslatedText value={block} />}
        </pre>
      );
    }

    return (
      <p key={i} className="whitespace-pre-wrap">
        {<TranslatedText value={lines.map((line, j) => {
          const parts = line.split(/(\*\*[^*]+\*\*)/g);
          return (
            <span key={j}>
              {<TranslatedText value={parts.map((p, k) =>
                p.startsWith("**") && p.endsWith("**") ? (
                  <strong key={k} className="font-semibold">
                    {<TranslatedText value={p.slice(2, -2)} />}
                  </strong>
                ) : (
                  p
                ),
              )} />}
              {<TranslatedText value={j < lines.length - 1 && "\n"} />}
            </span>
          );
        })} />}
      </p>
    );
  });
}

interface Message {
  role: "user" | "assistant";
  text: string;
  ms?: number;
}

export function ChatPanel({
  sessionId,
  suggestions = [],
  initialQuestion,
  onInitialConsumed,
}: ChatPanelProps) {
  const $t = useT();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [followups, setFollowups] = useState<string[]>([]);
  const conversationRef = useRef<string | null>(null);
  const sendingRef = useRef(false);
  const deferredQuestion = useRef(false);
  const [busy, setBusy] = useState(false);
  const [answerReady, setAnswerReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Шаги текущего ответа: «смотрю прайс», «готовлю ответ» */
  const [steps, setSteps] = useState<ChatStep[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, steps]);

  const send = useCallback(
    async (question: string, fromVoice = false) => {
      const q = question.trim();
      if (!q || q.length > 2000 || sendingRef.current || (voiceBusy && !fromVoice)) return;
      sendingRef.current = true;
      conversationRef.current ??= crypto.randomUUID();

      setError(null);
      setInput("");
      setMessages((m) => [...m, { role: "user", text: q }]);
      setSteps([]);
      setBusy(true);
      setAnswerReady(false);
      let answerShown = false;

      try {
        // История на сервере: он читает её по conversationId и сам решает,
        // что показать модели. Браузер присылает только новые слова.
        const res = await askAgent(q, {
          onAnswer: ({ answer, ms }) => {
            if (answerShown) return;
            answerShown = true;
            setMessages((m) => [...m, { role: "assistant", text: answer, ms }]);
            setAnswerReady(true);
          },
          sessionId,
          conversationId: sessionId ?? conversationRef.current,
          /**
           * Шаг приходит дважды: `start` и `done`. Обновляем запись по
           * `id`, а не добавляем новую — иначе список превратился бы в
           * пары «смотрю прайс / смотрю прайс ✓».
           */
          onStep: (step) =>
            setSteps((prev) => {
              const i = prev.findIndex((s) => s.id === step.id);
              if (i === -1) return [...prev, step];
              const next = [...prev];
              next[i] = step;
              return next;
            }),
        });
        if (!answerShown) setMessages((m) => [...m, { role: "assistant", text: res.answer, ms: res.ms }]);
        setFollowups(res.suggestions ?? []);
      } catch (e) {
        setError(requestErrorMessage(e, "Не удалось получить ответ. Попробуйте ещё раз."));
      } finally {
        sendingRef.current = false;
        setBusy(false);
        setSteps([]);
      }
    },
    [sessionId, voiceBusy],
  );

  // Внешний вопрос (клик по позиции в таблице) — задаём один раз
  useEffect(() => {
    if (initialQuestion && voiceBusy) deferredQuestion.current = true;
    if (initialQuestion && !voiceBusy) {
      onInitialConsumed?.();
      // A question selected while dictating joins the draft rather than discarding it.
      if (deferredQuestion.current) { deferredQuestion.current = false; setInput(previous => previous.trim() ? previous + "\n" + initialQuestion : initialQuestion); }
      else void send(initialQuestion);
      // Повторяем обработку только при смене внешнего вопроса или завершении записи.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion, voiceBusy]);

  return (
    <div className="flex h-full flex-col">
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto py-4 pr-1">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-4 px-2 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 ring-1 ring-inset ring-accent-600/10">
              <Sparkles className="h-5 w-5 text-accent-600" />
            </div>
            <div>
              <p className="font-medium text-slate-900">{$t("Вопросы по смете и прайсу")}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                {$t("Уточните наличие оборудования, стоимость или причины отсутствия цены.")}</p>
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div
            key={i}
            className={cn(
              "flex gap-2.5 animate-slide-up",
              m.role === "user" ? "flex-row-reverse" : "flex-row",
            )}
          >
            <div
              className={cn(
                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                m.role === "user"
                  ? "bg-slate-900 text-white"
                  : "bg-accent-50 text-accent-600 ring-1 ring-inset ring-accent-600/10",
              )}
            >
              {$t(m.role === "user" ? (
                <User className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Bot className="h-3.5 w-3.5" aria-hidden />
              ))}
            </div>

            <div
              className={cn(
                "max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                m.role === "user"
                  ? "rounded-tr-sm bg-slate-900 text-white"
                  : "rounded-tl-sm border border-slate-200 bg-white text-slate-800 shadow-sm",
              )}
            >
              {$t(renderText(m.text))}
              {m.ms !== undefined && (
                <p
                  className={cn(
                    "mt-2 text-2xs",
                    m.role === "user" ? "text-slate-400" : "text-slate-400",
                  )}
                >
                  {$t((m.ms / 1000).toFixed(1))} {$t(" с")}</p>
              )}
            </div>
          </div>
        ))}

        {busy && !answerReady && (
          <div className="flex gap-2.5">
            <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-accent-50 ring-1 ring-inset ring-accent-600/10">
              <Bot className="h-3.5 w-3.5 text-accent-600" aria-hidden />
            </div>
            <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 shadow-sm">
              {/**
               * Шаги вместо «Думаю…».
               *
               * Агент отвечает 4-8 секунд, и всё это время одно слово
               * «Думаю…» ничего не сообщало: непонятно, работает система
               * или повисла. Теперь видно, что происходит прямо сейчас.
               * Если шагов ещё нет (первый байт не пришёл) — возвращаемся
               * к спиннеру, чтобы не показывать пустой блок.
               */}
              {$t(steps.length === 0 ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-500" />
                  <span className="text-sm text-slate-500">{$t("Подготовка ответа…")}</span>
                </div>
              ) : (
                <ul className="space-y-1.5" aria-live="polite">
                  {steps.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 text-sm">
                      {$t(s.status === "done" ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
                      ) : (
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin text-accent-500"
                          aria-hidden
                        />
                      ))}
                      <span className={s.status === "done" ? "text-slate-500" : "text-slate-700"}>
                        {$t(s.label)}
                      </span>
                      {s.ms !== undefined && (
                        <span className="text-2xs text-slate-400">
                          {$t((s.ms / 1000).toFixed(1))} {$t(" с")}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            role="alert"
          >
            {$t(error)}
          </div>
        )}
      </div>

      {!busy && (messages.length === 0 ? suggestions : followups).length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(messages.length === 0 ? suggestions : followups).map((s) => (
            <button
              key={s}
              // type="button" обязателен: подсказки стоят рядом с формой
              // отправки, и без явного типа браузер считает их
              // отправляющими — сабмит формы вместо вопроса
              type="button"
              disabled={voiceBusy}
              onClick={() => send($t(s))}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs
                         text-slate-600 transition-all hover:border-accent-300
                         hover:bg-accent-50/50 hover:text-accent-700"
            >
              {$t(s)}
            </button>
          ))}
        </div>
      )}

      {input.length > 2000 && <p role="alert" className="mb-2 text-xs text-rose-600">{$t("Сократите вопрос до 2000 символов.")}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex items-end gap-2 border-t border-slate-100 pt-3"
      >
        <textarea
          rows={2}
          maxLength={2000}
          readOnly={voiceBusy}
          onKeyDown={(event) => { if(event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {event.preventDefault();event.currentTarget.form?.requestSubmit();} }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={$t(messages.length === 0 ? "Задайте вопрос по смете или прайсу" : "Продолжите диалог…")}
          className="field min-w-0 flex-1 resize-none !rounded-xl !py-2.5 !text-sm"
          aria-label={$t("Вопрос ассистенту")}
        />
        <VoiceInput authorize={async () => !!(await getCurrentUser())} disabled={busy} onBusy={setVoiceBusy} onError={setError} onText={text => {
          const question = [input.trim(), text.trim()].filter(Boolean).join(" ");
          if (question.length > 2000) {
            setInput(question);
            setError("Сократите вопрос до 2000 символов.");
            return;
          }
          // Результат приходит до сброса voiceBusy; остальные отправки остаются заблокированы.
          void send(question, true);
        }} />
        <button
          type="submit"
          className="btn-primary !px-3 !py-2.5"
          disabled={!input.trim() || input.length > 2000 || busy || voiceBusy}
          aria-label={$t("Отправить")}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
