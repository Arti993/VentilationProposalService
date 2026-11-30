export type EstimateJobStatus = "queued" | "processing" | "succeeded" | "failed";
export interface EstimateJobSummary {
  id: string;
  name: string;
  status: EstimateJobStatus;
  total: number;
  processed: number;
  attempt: number;
  error: string | null;
  createdAt: string;
}
export const JOB_ERROR = "Не удалось завершить проверку сметы. Повторите обработку.";
export const MAX_ESTIMATE_ROWS = 5000;
