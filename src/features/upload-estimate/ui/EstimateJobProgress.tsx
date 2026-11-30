"use client";
import { useT } from "@shared/i18n/useT";

import Link from "@shared/i18n/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import type { EstimateJobSummary } from "@shared/lib/estimate-jobs";

export function EstimateJobProgress({ job, busy, onRetry, onForget }: {
  job: EstimateJobSummary; busy: boolean; onRetry: () => void; onForget: () => void;
}) {
  const $t = useT();

  const failed = job.status === "failed";
  const progress = job.total ? Math.min(100, Math.round(job.processed/job.total*100)) : 0;
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5" aria-label={$t("Проверка сметы")}>
    <div className="flex items-start gap-3">
      {$t(failed ? <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-bad" aria-hidden /> : <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-accent-600" aria-hidden />)}
      <div className="min-w-0 flex-1">
        <h3 className="font-medium text-slate-900">{$t(failed ? "Обработка не завершена" : job.status === "queued" ? "Смета в очереди" : "Проверяем смету")}</h3>
        <p className="mt-1 break-words text-sm text-slate-500">{job.name}</p>
      </div>
    </div>
    {!failed && <>
      <div role="progressbar" aria-label={$t("Обработано позиций")} aria-valuemin={0} aria-valuemax={job.total || 1} aria-valuenow={job.processed}
        className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div style={{ width: `${progress}%` }} className="h-full rounded-full bg-accent-600 transition-[width]" /></div>
      <p className="text-xs text-slate-500" role="status">{$t(job.total ? `Обработано ${job.processed} из ${job.total} позиций` : "Получаем состояние обработки…")}</p>
    </>}
    <p className="text-sm leading-relaxed text-slate-500">{$t(failed ? job.error : "Можно закрыть эту страницу. Готовый отчёт появится в истории смет.")}</p>
    <div className="flex flex-wrap gap-2">
      {failed && <button type="button" className="btn-primary text-sm" disabled={busy} onClick={onRetry}>{$t("Повторить обработку")}</button>}
      <Link href="/history" prefetch={true} className="btn-secondary text-sm">{$t("История смет")}</Link>
      <button type="button" className="btn-secondary text-sm" onClick={onForget}>{$t("Загрузить другую смету")}</button>
    </div>
  </section>;
}
