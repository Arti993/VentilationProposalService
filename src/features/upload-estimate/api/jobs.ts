import type { EstimateJobSummary } from "@shared/lib/estimate-jobs";
import type { UploadResponse } from "@entities/estimate/model/types";

export async function readEstimateJob(id: string, signal?: AbortSignal): Promise<EstimateJobSummary> {
  const response = await fetch(`/api/estimate-jobs/${encodeURIComponent(id)}`, { signal, cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !data.ok) throw Object.assign(new Error(data.error || "Не удалось проверить состояние сметы."), { status: response.status });
  return data.job;
}
export async function retryEstimateJob(id: string): Promise<EstimateJobSummary> {
  const response = await fetch(`/api/estimate-jobs/${encodeURIComponent(id)}/retry`, { method: "POST" });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || "Не удалось повторить обработку.");
  return data.job;
}
export async function readEstimateResult(id: string, signal?: AbortSignal): Promise<UploadResponse> {
  const response = await fetch(`/api/estimate-jobs/${encodeURIComponent(id)}/result`, { signal, cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || "Не удалось открыть смету.");
  return data;
}
