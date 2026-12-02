"use client";
import { useT } from "@shared/i18n/useT";


import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@shared/i18n/navigation";
import { ArrowUpRight, FileText, Loader2, Search } from "lucide-react";
import type { EstimateHistoryPage, SavedEstimate } from "@shared/lib/estimate-history";
import { formatMoney } from "@shared/lib/cn";
import { requestErrorMessage } from "@shared/lib/errors";
import { DownloadProposal } from "@features/download-proposal";

import { ProcessingEstimates } from "./ProcessingEstimates";

const date = (s: string, locale = "ru") => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(s));

export function EstimateHistoryList() {
  const $t = useT();

  const [items, setItems] = useState<SavedEstimate[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState({ q: "", revision: 0 });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async (q: string, after: string | null) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ q });
      if (after) params.set("cursor", after);
      const response = await fetch(`/api/estimates?${params}`, { signal: current.signal, cache: "no-store" });
      const data = await response.json() as EstimateHistoryPage & { ok: boolean; error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error || "Не удалось загрузить историю.");
      if (current.signal.aborted) return;
      setItems(previous => after ? [...previous, ...data.estimates] : data.estimates);
      setCursor(data.nextCursor);
    } catch (e) {
      if (!current.signal.aborted) setError(requestErrorMessage(e, "Не удалось загрузить историю. Попробуйте ещё раз."));
    } finally {
      if (!current.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    setItems([]);
    setCursor(null);
    void load(query.q, null);
    return () => controller.current?.abort();
  }, [query.q, query.revision, load]);

  const refresh = useCallback(() => setQuery(previous => ({ ...previous, revision: previous.revision + 1 })), []);
  return <div className="mt-8 space-y-5">
    <ProcessingEstimates onSettled={refresh} />
    <form role="search" className="flex gap-2" onSubmit={event => {
      event.preventDefault();
      setQuery(previous => ({ q: draft.trim(), revision: previous.revision + 1 }));
    }}>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden />
        <input aria-label={$t("Название сметы")} placeholder={$t("Поиск по названию сметы")} value={draft} maxLength={100}
          onChange={event => setDraft(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-100" />
      </div>
      <button className="btn-secondary text-sm" type="submit">{$t("Найти")}</button>
    </form>

    {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-bad">
      <p>{$t(error)}</p><button type="button" className="font-medium underline" onClick={() => void load(query.q, cursor)}>{$t("Повторить")}</button>
    </div>}

    <div aria-busy={busy} className="space-y-3">
      {items.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
          <span className="hidden rounded-xl bg-accent-50 p-2.5 text-accent-600 sm:block"><FileText className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0 flex-1 basis-48">
            <Link prefetch={true} href={`/app/${item.id}`} className="break-words text-base font-semibold text-slate-900 hover:text-accent-600">{item.name}</Link>
            <p className="mt-1 text-xs text-slate-500"><time dateTime={item.createdAt}>{$t(date(item.createdAt, $t.locale))}</time></p>
          </div>
          <p className="shrink-0 text-sm font-semibold tabular text-slate-900 sm:text-base">{$t(formatMoney(item.totalSum, $t.locale))}</p>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-500">{$t("Позиций: ")}{$t(item.totalCount)} <span aria-hidden>·</span> {$t(" С ценой: ")}{$t(item.pricedCount)} <span aria-hidden>·</span> {$t(" Требуют внимания: ")}{$t(item.attentionCount)}</p>
        <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-4">
          <Link prefetch={true} href={`/app/${item.id}`} className="btn-secondary text-sm">{$t("Открыть отчёт")}<ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
          <DownloadProposal sessionId={item.id} pricedCount={item.pricedCount} report />
        </div>
      </article>)}
      {busy && <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{$t("Загружаем сметы…")}</div>}
      {!busy && !error && items.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 py-14 text-center">
        <FileText className="mx-auto h-8 w-8 text-slate-300" aria-hidden />
        <h2 className="mt-3 font-medium text-slate-900">{$t(query.q ? "Сметы не найдены" : "У вас ещё нет сохранённых смет")}</h2>
        <p className="mt-2 px-4 text-sm text-slate-500">{$t(query.q ? "Попробуйте изменить название в поиске." : "Загрузите первую смету — расчёт и отчёт сохранятся в истории.")}</p>
        {!query.q && <Link prefetch={true} href="/app" className="btn-primary mt-5 text-sm">{$t("Загрузить смету")}</Link>}
      </div>}
    </div>
    {cursor && !busy && <div className="text-center"><button type="button" className="btn-secondary text-sm" onClick={() => void load(query.q, cursor)}>{$t("Показать ещё")}</button></div>}
  </div>;
}
