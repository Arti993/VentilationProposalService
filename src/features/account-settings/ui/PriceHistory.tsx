"use client";
import { useT } from "@shared/i18n/useT";

import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, History, RefreshCw, FileSpreadsheet } from "lucide-react";
import { fetchPriceHistory, restorePrice, type RestoredPrice } from "../api/priceHistory";
import type { PriceHistoryPage, PriceVersion } from "@shared/lib/price-history";
import { requestErrorMessage } from "@shared/lib/errors";

const date = (iso: string, locale = "ru") => new Intl.DateTimeFormat(locale, {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Moscow",
}).format(new Date(iso));

export function PriceHistory({ revision, onRestored, onBusy, disabled = false }: {
  disabled?: boolean; revision: string; onRestored: (price: RestoredPrice) => void; onBusy: (busy: boolean) => void;
}) {
  const $t = useT();

  const [page, setPage] = useState<PriceHistoryPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PriceVersion | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const mutation = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    setLoading(true); setPending(null); setError(null);
    void fetchPriceHistory().then((p) => { if (generation.current === current) setPage(p); })
      .catch((e) => { if (generation.current === current) setError(requestErrorMessage(e, "Не удалось загрузить историю.")); })
      .finally(() => { if (generation.current === current) setLoading(false); });
    return () => { generation.current++; };
  }, [revision]);

  useEffect(() => {
    if (disabled) { setPending(null); setNotice(null); }
  }, [disabled]);

  async function load(more: boolean) {
    const current = ++generation.current;
    setLoading(true); setError(null); setPending(null);
    try {
      const next = await fetchPriceHistory(more ? page?.nextCursor ?? null : null);
      if (generation.current !== current) return;
      if (more && page?.activeVersionId !== next.activeVersionId) {
        const first = await fetchPriceHistory();
        if (generation.current === current) setPage(first);
      } else {
        setPage((prev) => more && prev
          ? { ...next, versions: [...prev.versions, ...next.versions.filter((v) => !prev.versions.some((old) => old.id === v.id))] }
          : next);
      }
    } catch (e) { if (generation.current === current) setError(requestErrorMessage(e, "Не удалось загрузить историю.")); }
    finally { if (generation.current === current) setLoading(false); }
  }

  async function confirm() {
    if (!pending || !page || mutation.current || disabled) return;
    mutation.current = true; setRestoring(true); onBusy(true); setError(null); setNotice(null);
    try {
      const result = await restorePrice(pending.id, page.activeVersionId);
      onRestored(result); setPending(null);
      setNotice(`Прайс «${result.fileName}» восстановлен. Новые сметы будут рассчитаны по этой версии.`);
    } catch (e) {
      setError(requestErrorMessage(e, "Не удалось восстановить прайс."));
      setPending(null);
    } finally { mutation.current = false; setRestoring(false); onBusy(false); }
  }

  return <div className="border-t border-slate-100">
    <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-6 sm:px-7">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{$t("История версий")}</h3>
        <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-500">{$t("Восстановленный прайс будет использоваться в новых расчётах. Готовые предложения сохранят прежние цены.")}</p>
      </div>
      <button type="button" disabled={loading || restoring || disabled} onClick={() => void load(false)} aria-label={$t("Обновить историю")} title={$t("Обновить историю")} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden /></button>
    </div>
    <div className="px-5 sm:px-7">
      {notice && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{$t(notice)}</p>}
      {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{$t(error)}</p>}
      {pending && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
        <p className="break-words text-sm font-medium text-slate-900">{$t("Восстановить «")}{pending.fileName}{$t("» от ")}{date(pending.createdAt, $t.locale)}{$t("? Текущий прайс останется в истории.")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={restoring || disabled} onClick={() => void confirm()} className="btn-primary !px-3 !py-2 !text-xs">{restoring && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> }{$t(restoring ? "Восстанавливаем…" : "Подтвердить восстановление")}</button>
          <button type="button" disabled={restoring || disabled} onClick={() => setPending(null)} className="btn-secondary !px-3 !py-2 !text-xs">{$t("Отмена")}</button>
        </div>
      </div>}
    </div>
    {loading && !page && <p role="status" className="flex items-center gap-2 px-5 py-7 text-sm text-slate-500 sm:px-7"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{$t("Загружаем историю…")}</p>}
    {page?.versions.length === 0 && !loading && <div className="mx-5 mb-6 rounded-xl bg-slate-50 px-5 py-7 text-center sm:mx-7">
      <History className="mx-auto mb-3 h-5 w-5 text-slate-400" aria-hidden />
      <p className="text-sm font-medium text-slate-700">{$t("История прайса пуста")}</p>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{$t("Загруженные версии прайса будут доступны здесь для восстановления.")}</p>
    </div>}
    {!!page?.versions.length && <>
      <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_160px_80px_140px] gap-4 border-y border-slate-100 bg-slate-50/70 px-7 py-2.5 text-xs font-medium text-slate-500 md:grid">
        <span>{$t("Файл и версия")}</span><span>{$t("Дата загрузки")}</span><span className="text-right">{$t("Позиций")}</span><span />
      </div>
      <ul aria-label={$t("История версий")} className="divide-y divide-slate-100">
        {page.versions.map(v => <li key={v.id} className="grid gap-x-4 gap-y-3 px-5 py-4 sm:px-7 md:grid-cols-[minmax(0,1fr)_160px_80px_140px] md:items-center">
          <div className="flex min-w-0 items-start gap-3">
            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <div className="min-w-0"><p className="break-words text-sm font-medium text-slate-800">{v.fileName}</p>
              {v.source !== "upload" && <p className="mt-1 text-xs text-slate-400">{$t(v.source === "restore" ? "Восстановленная версия" : "Ранее загруженная версия")}</p>}
            </div>
          </div>
          <div className="pl-7 text-xs text-slate-500 md:pl-0">{date(v.createdAt, $t.locale)}<span className="md:hidden"> · {$t("Позиций")}: {new Intl.NumberFormat($t.locale).format(v.itemCount)}</span></div>
          <p className="hidden text-right text-sm tabular-nums text-slate-600 md:block">{new Intl.NumberFormat($t.locale).format(v.itemCount)}</p>
          <div className="pl-7 md:justify-self-end md:pl-0">
            {page.activeVersionId === v.id ? <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">{$t("Текущий прайс")}</span>
              : <button type="button" disabled={restoring || loading || disabled} onClick={() => { setPending(v); setNotice(null); }} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" aria-hidden />{$t("Восстановить")}</button>}
          </div>
        </li>)}
      </ul>
    </>}
    {page?.nextCursor && <div className="border-t border-slate-100 px-5 py-4 sm:px-7"><button type="button" disabled={loading || restoring || disabled} onClick={() => void load(true)} className="text-xs font-medium text-accent-700 disabled:opacity-50">{$t(loading ? "Загружаем историю…" : "Показать ещё")}</button></div>}
  </div>;
}
