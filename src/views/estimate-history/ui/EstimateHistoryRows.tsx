"use client";
import Link from "@shared/i18n/navigation";
import { useT } from "@shared/i18n/useT";
import { ArrowUpRight } from "lucide-react";
import { DownloadProposal } from "@features/download-proposal";
import { formatMoney } from "@shared/lib/cn";
import type { SavedEstimate } from "@shared/lib/estimate-history";

export function EstimateHistoryRows({items}:{items:SavedEstimate[]}) {
 const t=useT();
 const dates=new Intl.DateTimeFormat(t.locale,{dateStyle:"short",timeStyle:"short"});
 return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
  <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_76px_100px_140px_80px] items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 md:grid">
   <span>{t("Смета")}</span><span className="text-right">{t("Позиций")}</span><span className="text-right">{t("На проверку")}</span><span className="text-right">{t("Итог")}</span><span className="text-right">{t("Действия")}</span>
  </div>
  <ul className="divide-y divide-slate-100">
   {items.map(item=><li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-1.5 transition-colors hover:bg-slate-50/80 md:grid-cols-[minmax(0,1fr)_76px_100px_140px_80px] md:px-4">
    <div className="min-w-0">
     <Link href={`/app/${item.id}`} prefetch className="block truncate rounded text-sm font-medium leading-5 text-slate-900 hover:text-accent-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500" title={item.name}>{item.name}</Link>
     <p className="truncate text-xs leading-4 text-slate-500"><time dateTime={item.createdAt}>{dates.format(new Date(item.createdAt))}</time><span className="ml-2" title={t("С ценой")}>{t("С ценой")}: {item.pricedCount}</span></p>
    </div>
    <span className="hidden text-right text-sm tabular-nums text-slate-600 md:block"><span className="sr-only">{t("Позиций")}: </span>{item.totalCount}</span>
    <span className="hidden text-right md:block"><span className="sr-only">{t("Требуют внимания")}: </span>{item.attentionCount>0?<span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium tabular-nums text-amber-800">{item.attentionCount}</span>:<span className="text-xs text-slate-400">—</span>}</span>
    <p className="col-start-2 row-start-1 whitespace-nowrap text-right text-sm font-semibold tabular-nums text-slate-900 md:col-start-auto md:row-start-auto">{formatMoney(item.totalSum,t.locale)}</p>
    <p className="min-w-0 text-xs text-slate-500 md:hidden">{t("Позиций")}: {item.totalCount}<span className={item.attentionCount>0?"ml-2 text-amber-800":"ml-2"}>{t("На проверку")}: {item.attentionCount}</span></p>
    <div className="flex items-center justify-end gap-1">
     <Link href={`/app/${item.id}`} prefetch aria-label={t("Открыть отчёт")+": "+item.name} title={t("Открыть отчёт")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-accent-50 hover:text-accent-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500"><ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
     <DownloadProposal sessionId={item.id} pricedCount={item.pricedCount} report iconOnly />
    </div>
   </li>)}
  </ul>
 </div>;
}
