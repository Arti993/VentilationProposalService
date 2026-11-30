"use client";
import { useState } from "react";
import { FileSpreadsheet, Check } from "lucide-react";
import { useT } from "@shared/i18n/useT";
import { UploadPrice } from "@features/upload-price";
import { PriceHistory } from "./PriceHistory";
import type { RestoredPrice } from "../api/priceHistory";

export interface PriceCardProps {
  hasOwnPrice: boolean; fileName: string | null; itemCount: number | null; uploadedAt: string | null; total: number;
}
export function PriceCard({ hasOwnPrice, fileName, itemCount, uploadedAt, total }: PriceCardProps) {
  const $t = useT();
  const [fresh, setFresh] = useState<RestoredPrice | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const loaded = hasOwnPrice || fresh !== null;
  const shownName = fresh?.fileName ?? fileName;
  const shownCount = fresh?.inserted ?? itemCount ?? total;
  const timestamp = fresh?.uploadedAt ?? uploadedAt;
  const shownDate = timestamp && Number.isFinite(Date.parse(timestamp)) ? new Intl.DateTimeFormat($t.locale, {dateStyle:"medium",timeZone:"Europe/Moscow"}).format(new Date(timestamp)) : null;
  return <section aria-labelledby="price-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-7">
      <h2 id="price-heading" className="text-base font-semibold text-slate-900">{$t("Прайс-лист")}</h2>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${loaded ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{loaded && <Check className="h-3 w-3" aria-hidden /> }{$t(loaded ? "Активен" : "Демонстрационный")}</span>
    </div>
    <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
      <div className="min-w-0">
        <div className="flex items-start gap-3.5">
          <span className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-accent-600"><FileSpreadsheet className="h-6 w-6" aria-hidden /></span>
          <div className="min-w-0 pt-0.5">
            <p className="break-words text-sm font-semibold text-slate-900">{loaded ? shownName ?? $t("Текущий прайс") : $t("Демонстрационный прайс")}</p>
            {loaded && <p className="mt-1.5 text-xs text-slate-500">{$t("Позиций")}: {new Intl.NumberFormat($t.locale).format(shownCount)}{loaded && shownDate && <> · {shownDate}</>}</p>}
          </div>
        </div>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-500">{$t(loaded ? "Прайс используется для расчёта новых смет." : "Загрузите прайс поставщика, чтобы рассчитывать сметы по вашим ценам.")}</p>
      </div>
      <fieldset disabled={historyBusy} className="min-w-0 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 disabled:opacity-50 sm:p-5">
        <legend className="sr-only">{$t(loaded ? "Обновление прайса" : "Загрузка прайса")}</legend>
        <p className="text-sm font-medium text-slate-900">{$t(loaded ? "Обновление прайса" : "Загрузка прайса")}</p>
        <p className="mb-4 mt-1.5 text-xs leading-relaxed text-slate-500">{$t("Excel или CSV с колонками «Наименование» и «Цена».")}</p>
        <UploadPrice variant="settings" hasOwnPrice={loaded} onBusy={setUploadBusy} onUploaded={(info) => setFresh({...info, uploadedAt:new Date().toISOString()})} />
      </fieldset>
    </div>
    <PriceHistory revision={fresh?.uploadedAt ?? "initial"} onRestored={setFresh} onBusy={setHistoryBusy} disabled={uploadBusy} />
  </section>;
}
