"use client";
import { useT } from "@shared/i18n/useT";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { EstimateJobSummary } from "@shared/lib/estimate-jobs";
import { retryEstimateJob } from "@features/upload-estimate";
import { requestErrorMessage } from "@shared/lib/errors";

export function ProcessingEstimates({ onSettled }: { onSettled: () => void }) {
  const $t = useT();

  const [jobs, setJobs] = useState<EstimateJobSummary[]>([]);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const previous = useRef<string[]>([]);
  const settled = useRef(onSettled);
  useEffect(() => { settled.current = onSettled; }, [onSettled]);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      let delay = 15000;
      try {
        const response = await fetch("/api/estimate-jobs", { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || "Не удалось загрузить список обрабатываемых смет.");
        const next = data.jobs as EstimateJobSummary[];
        if (controller.signal.aborted) return;
        const active = next.filter(job => ["queued", "processing"].includes(job.status));
        if (previous.current.some(id => !active.some(job => job.id === id))) settled.current();
        previous.current = active.map(job => job.id);
        setJobs(next.filter(job => job.status !== "succeeded")); setError(null);
        delay = active.length ? 4000 : 15000;
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(requestErrorMessage(e, "Не удалось загрузить список обрабатываемых смет."));
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void poll(), delay);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);
  async function retry(id: string) {
    if (retrying) return;
    setRetrying(id);
    try { const next = await retryEstimateJob(id); setJobs(items => items.map(job => job.id === id ? next : job)); setError(null); }
    catch (e) { setError(requestErrorMessage(e, "Не удалось повторить обработку.")); }
    finally { setRetrying(null); }
  }
  if (!jobs.length && !error) return null;
  return <section className="space-y-3" aria-label={$t("Сметы в обработке")}>
    {error && <p role="alert" className="text-sm text-bad">{$t(error)}</p>}
    {jobs.map(job => <article key={job.id} className="rounded-2xl border border-accent-100 bg-accent-50/40 p-5">
      <div className="flex items-start gap-2">
        {job.status !== "failed" && <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-accent-600" aria-hidden />}
        <p className="min-w-0 break-words text-sm font-medium text-slate-900">{job.name}</p>
      </div>
      <p className="mt-2 text-sm text-slate-500">{$t(job.status === "failed" ? job.error : job.status === "queued" ? "В очереди на проверку" : `Обработано ${job.processed} из ${job.total} позиций`)}</p>
      {job.status === "failed" && <button type="button" className="btn-secondary mt-3 text-sm" disabled={retrying !== null} onClick={() => void retry(job.id)}>{$t(retrying === job.id ? "Запускаем…" : "Повторить обработку")}</button>}
    </article>)}
  </section>;
}
