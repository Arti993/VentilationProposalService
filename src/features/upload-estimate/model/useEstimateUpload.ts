"use client";
import { useEffect, useRef, useState } from "react";
import { uploadEstimate } from "@shared/api/client";
import { requestErrorMessage } from "@shared/lib/errors";
import type { EstimateJobSummary } from "@shared/lib/estimate-jobs";
import type { EstimateSession } from "@entities/estimate/model/types";
import { readEstimateJob, readEstimateResult, retryEstimateJob } from "../api/jobs";

const STORAGE_KEY = "kp:estimate-job:v1";
function remember(id: string | null) {
  try { if (id) localStorage.setItem(STORAGE_KEY, id); else localStorage.removeItem(STORAGE_KEY); } catch { /* Storage may be disabled. */ }
}
export function useEstimateUpload(onLoaded: (session: EstimateSession & { id: string }) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<EstimateJobSummary | null>(null);
  const loaded = useRef(onLoaded);
  const request = useRef<{ file: File; id: string } | null>(null);
  useEffect(() => { loaded.current = onLoaded; }, [onLoaded]);
  useEffect(() => {
    try {
      const id = localStorage.getItem(STORAGE_KEY);
      if (id && /^[0-9a-f-]{36}$/i.test(id)) {
        setJob({ id, name: "Смета", status: "queued", total: 0, processed: 0, attempt: 0, error: null, createdAt: "" });
        setBusy(true);
      }
    } catch { /* Continue without local persistence. */ }
  }, []);
  const jobId = job?.id;
  const attempt = job?.attempt;
  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await readEstimateJob(jobId!, controller.signal);
        if (controller.signal.aborted) return;
        setJob(next); setError(null);
        if (next.status === "failed") { setBusy(false); return; }
        if (next.status === "succeeded") {
          const result = await readEstimateResult(jobId!, controller.signal);
          if (!controller.signal.aborted) { remember(null); setJob(null); setBusy(false); loaded.current(result.session); }
          return;
        }
        setBusy(true);
      } catch (e) {
        if (controller.signal.aborted) return;
        if ([401, 404].includes((e as { status?: number }).status ?? 0)) {
          remember(null); setJob(null); setBusy(false);
          setError(requestErrorMessage(e, "Смета недоступна.")); return;
        }
        setError(requestErrorMessage(e, "Не удалось проверить состояние сметы. Повторяем подключение…"));
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 3000);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [jobId, attempt]);

  async function submit(file: File) {
    setBusy(true); setError(null);
    try {
      if (request.current?.file !== file) request.current = { file, id: crypto.randomUUID() };
      const response = await uploadEstimate(file, request.current.id);
      request.current = null;
      if ("job" in response) { remember(response.job.id); setJob(response.job); }
      else { setBusy(false); loaded.current(response.session); }
    } catch (e) { setBusy(false); setError(requestErrorMessage(e, "Не удалось загрузить смету. Попробуйте ещё раз.")); }
  }
  async function retry() {
    if (!job) return;
    setBusy(true); setError(null);
    try { setJob(await retryEstimateJob(job.id)); }
    catch (e) { setBusy(false); setError(requestErrorMessage(e, "Не удалось повторить обработку.")); }
  }
  function forget() { remember(null); setJob(null); setBusy(false); setError(null); }
  return { busy, error, setError, job, submit, retry, forget };
}
