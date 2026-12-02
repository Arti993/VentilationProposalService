"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, Trash2, ArrowRight } from "lucide-react";
import { VoiceInput } from "@shared/ui/VoiceInput";
import { useT } from "@shared/i18n/useT";
import { getCurrentUser } from "@features/auth/api/client";
import {
  DICTATION_UNITS,
  dictatedOutputSchema,
  dictatedEstimateFile,
  type DictatedRow,
} from "@shared/lib/dictated-estimate";
import { requestErrorMessage } from "@shared/lib/errors";
export function DictatedEstimate({
  disabled,
  externalError,
  onConfirm,
  onWorking,
}: {
  disabled: boolean;
  externalError: string | null;
  onConfirm: (file: File) => Promise<void>;
  onWorking: (busy: boolean) => void;
}) {
  const t = useT(),
    [transcript, setTranscript] = useState(""),
    [rows, setRows] = useState<DictatedRow[]>([]),
    [warnings, setWarnings] = useState<string[]>([]),
    [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false),
    [parsing, setParsing] = useState(false),
    [preparing, setPreparing] = useState(false),
    [name, setName] = useState(t("Смета с голоса"));
  const sequence = useRef(0),
    request = useRef<AbortController | null>(null),
    submitting = useRef(false);
  const working = recording || parsing || preparing;
  useEffect(() => {
    onWorking(working);
  }, [working, onWorking]);
  useEffect(
    () => () => {
      sequence.current++;
      request.current?.abort();
      onWorking(false);
    },
    [onWorking],
  );
  function changeText(value: string) {
    sequence.current++;
    request.current?.abort();
    setParsing(false);
    setTranscript(value);
    setRows([]);
    setWarnings([]);
    setError(null);
  }
  async function analyze(value: string) {
    const ticket = ++sequence.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setParsing(true);
    setError(null);
    setRows([]);
    setWarnings([]);
    try {
      const response = await fetch("/api/voice/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: value }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(35000),
        ]),
      });
      const data = await response.json();
      if (ticket !== sequence.current) return;
      if (!response.ok || data.ok !== true)
        throw new Error(
          data.error ??
            "Не удалось сформировать список оборудования. Проверьте текст и повторите попытку.",
        );
      const preview = dictatedOutputSchema.parse({
        rows: data.rows,
        warnings: data.warnings,
      });
      setRows(preview.rows);
      setWarnings(preview.warnings);
    } catch (e) {
      if (ticket === sequence.current)
        setError(
          requestErrorMessage(
            e,
            "Не удалось сформировать список оборудования. Проверьте текст и повторите попытку.",
          ),
        );
    } finally {
      if (ticket === sequence.current) {
        setParsing(false);
        request.current = null;
      }
    }
  }
  function update(index: number, change: Partial<DictatedRow>) {
    setRows((previous) =>
      previous.map((row, i) => (i === index ? { ...row, ...change } : row)),
    );
    setError(null);
  }
  async function confirm() {
    if (submitting.current || working || disabled) return;
    submitting.current = true;
    setPreparing(true);
    setError(null);
    try {
      const file = await dictatedEstimateFile(rows, name);
      await onConfirm(file);
    } catch {
      setError(
        "Проверьте наименования, количество и единицы измерения всех позиций.",
      );
    } finally {
      submitting.current = false;
      setPreparing(false);
    }
  }
  const blocked = disabled || working;
  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {t("Смета голосом")}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            {t(
              "Назовите оборудование, размеры и количество. Затем проверьте позиции перед расчётом.",
            )}
          </p>
        </div>
        <VoiceInput
          intent="estimate"
          disabled={disabled || parsing || preparing}
          authorize={async () => !!(await getCurrentUser())}
          onBusy={setRecording}
          onError={setError}
          onText={(text) => {
            const combined = [transcript.trim(), text.trim()]
              .filter(Boolean)
              .join(" ");
            setTranscript(combined);
            void analyze(combined);
          }}
        />
      </div>
      <div>
        <label
          htmlFor="dictated-text"
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          {t("Текст сметы")}
        </label>
        <textarea
          id="dictated-text"
          rows={3}
          maxLength={2000}
          value={transcript}
          disabled={disabled || recording || preparing}
          onChange={(event) => changeText(event.target.value)}
          placeholder={t(
            "Например: воздуховод 315 — десять метров, тройник 315 на 200 — три штуки.",
          )}
          className="field min-w-0 w-full resize-y !text-sm"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-slate-400">
            {transcript.length}/2000
          </span>
          <button
            type="button"
            className="btn-secondary !py-2 text-sm"
            disabled={
              blocked ||
              transcript.trim().length < 3 ||
              transcript.length > 2000
            }
            onClick={() => void analyze(transcript)}
          >
            {parsing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("Формируем список оборудования…")}
              </>
            ) : (
              t("Сформировать список")
            )}
          </button>
        </div>
      </div>
      {(error || externalError) && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
        >
          {t(error || externalError)}
        </p>
      )}
      {warnings.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {warnings.map((warning, i) => (
            <li key={i}>{warning}</li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <div className="space-y-4 border-t border-slate-100 pt-5">
          <div>
            <h3 className="font-medium text-slate-900">
              {t("Проверьте позиции")}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Уточните размеры, количество и единицы. Расчёт начнётся только после подтверждения.",
              )}
            </p>
          </div>
          <div className="space-y-3">
            {rows.map((row, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="flex items-start gap-2">
                  <label className="min-w-0 flex-1">
                    <span className="mb-1.5 block text-xs font-medium text-slate-500">
                      {t("Позиция")} {index + 1}
                    </span>
                    <textarea
                      rows={2}
                      aria-label={t("Позиция") + " " + (index + 1)}
                      value={row.name}
                      maxLength={300}
                      disabled={blocked}
                      onChange={(event) =>
                        update(index, { name: event.target.value })
                      }
                      className="field w-full min-w-0 !bg-white !text-sm"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={blocked}
                    className="mt-6 rounded-lg p-2 text-slate-400 hover:bg-white hover:text-rose-600 disabled:opacity-40"
                    aria-label={t("Удалить позицию") + " " + (index + 1)}
                    onClick={() =>
                      setRows((previous) =>
                        previous.filter((_, i) => i !== index),
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-slate-500">
                      {t("Количество")}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      aria-label={t("Количество") + " " + (index + 1)}
                      value={row.qty ?? ""}
                      disabled={blocked}
                      onChange={(event) =>
                        update(index, {
                          qty: Number.isFinite(event.target.valueAsNumber)
                            ? event.target.valueAsNumber
                            : null,
                        })
                      }
                      className="field w-full min-w-0 !bg-white !text-sm"
                    />
                  </label>
                  <label className="min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-slate-500">
                      {t("Единица измерения")}
                    </span>
                    <select
                      aria-label={t("Единица измерения") + " " + (index + 1)}
                      value={row.unit ?? ""}
                      disabled={blocked}
                      onChange={(event) =>
                        update(index, {
                          unit:
                            (event.target.value as DictatedRow["unit"]) || null,
                        })
                      }
                      className="field w-full min-w-0 !bg-white !text-sm"
                    >
                      <option value="">{t("Укажите единицу")}</option>
                      {DICTATION_UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {t(unit)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {row.note && (
                  <p className="mt-2 text-xs leading-relaxed text-amber-700">
                    {row.note}
                  </p>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn-ghost !py-2 text-sm"
            disabled={blocked || rows.length >= 30}
            onClick={() =>
              setRows((previous) => [
                ...previous,
                { name: "", qty: null, unit: null, note: "" },
              ])
            }
          >
            <Plus className="h-4 w-4" />
            {t("Добавить позицию")}
          </button>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-slate-700">
              {t("Название сметы")}
            </span>
            <input
              value={name}
              maxLength={100}
              disabled={blocked}
              onChange={(event) => setName(event.target.value)}
              className="field w-full !text-sm"
            />
          </label>
          <button
            type="button"
            className="btn-primary min-h-11 w-full"
            disabled={blocked || !rows.length}
            onClick={() => void confirm()}
          >
            {preparing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {t(disabled ? "Обработка…" : "Подтвердить и рассчитать")}
          </button>
        </div>
      )}
    </section>
  );
}
