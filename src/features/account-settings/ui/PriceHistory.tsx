"use client";
import { useT } from "@shared/i18n/useT";

import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { fetchPriceHistory, restorePrice, type RestoredPrice } from "../api/priceHistory";
import type { PriceHistoryPage, PriceVersion } from "@shared/lib/price-history";
import { requestErrorMessage } from "@shared/lib/errors";

const date = (iso: string, locale = "ru") => new Intl.DateTimeFormat(locale, {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Moscow",
}).format(new Date(iso));

export function PriceHistory({ revision, onRestored, onBusy }: {
  revision: string; onRestored: (price: RestoredPrice) => void; onBusy: (busy: boolean) => void;
}) {
  const $t = useT();

  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<PriceHistoryPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PriceVersion | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const mutation = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    if (!open) return;
    const current = ++generation.current;
    setLoading(true); setPending(null); setError(null);
    void fetchPriceHistory().then((p) => { if (generation.current === current) setPage(p); })
      .catch((e) => { if (generation.current === current) setError(requestErrorMessage(e, "Не удалось загрузить историю.")); })
      .finally(() => { if (generation.current === current) setLoading(false); });
    return () => { generation.current++; };
  }, [revision, open]);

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
    if (!pending || !page || mutation.current) return;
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

  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="mt-4 rounded-xl border border-slate-200">
      <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{$t("История прайса")}</summary>
      <div className="space-y-3 border-t border-slate-200 p-4">
        <p className="text-xs leading-relaxed text-slate-500">{$t("Восстановление применяется к новым сметам. Готовые КП не изменятся.")}</p>
        {notice && <p role="status" className="text-sm text-emerald-700">{$t(notice)}</p>}
        {error && <p role="alert" className="text-sm text-rose-700">{$t(error)}</p>}
        {loading && <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{$t("Загружаем историю…")}</p>}
        {page?.versions.length === 0 && !loading && <p className="text-sm text-slate-500">{$t("История появится после следующей загрузки прайса. Текущий прайс будет сохранён перед заменой.")}</p>}
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {page?.versions.map((v) => <li key={v.id} className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-slate-900">{v.fileName}</p>
              <p className="mt-1 text-xs text-slate-500">{$t(date(v.createdAt, $t.locale))} · {$t(v.itemCount)} {$t(" позиций")}</p>
              {v.source !== "upload" && <p className="mt-1 text-xs text-slate-500">{$t(v.source === "restore" ? "Восстановленная версия" : "Снимок ранее загруженного прайса")}</p>}
            </div>
            {$t(page.activeVersionId === v.id ? <span className="shrink-0 text-xs font-medium text-emerald-700">{$t("Текущий прайс")}</span>
              : <button type="button" disabled={restoring || loading} onClick={() => { setPending(v); setNotice(null); }} className="btn-secondary shrink-0 !px-3 !py-2 !text-xs"><RotateCcw className="h-3.5 w-3.5" aria-hidden />{$t("Восстановить")}</button>)}
          </li>)}
        </ul>
        {pending && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="break-words text-sm text-slate-800">{$t("Восстановить «")}{pending.fileName}{$t("» от ")}{$t(date(pending.createdAt, $t.locale))}{$t("? Текущий прайс останется в истории.")}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={restoring} onClick={() => void confirm()} className="btn-primary !px-3 !py-2 !text-xs">{$t(restoring ? "Восстанавливаем…" : "Подтвердить восстановление")}</button>
            <button type="button" disabled={restoring} onClick={() => setPending(null)} className="btn-secondary !px-3 !py-2 !text-xs">{$t("Отмена")}</button></div>
        </div>}
        <div className="flex flex-wrap gap-3">
          {page?.nextCursor && <button type="button" disabled={loading || restoring} onClick={() => void load(true)} className="text-xs font-medium text-accent-700 disabled:opacity-50">{$t("Показать ещё")}</button>}
          <button type="button" disabled={loading || restoring} onClick={() => void load(false)} className="text-xs font-medium text-slate-600 disabled:opacity-50">{$t("Обновить историю")}</button>
        </div>
      </div>
    </details>
  );
}
