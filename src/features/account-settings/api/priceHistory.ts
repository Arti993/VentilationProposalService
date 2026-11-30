import type { PriceHistoryPage } from "@shared/lib/price-history";
async function response<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error ?? "Не удалось выполнить запрос. Попробуйте ещё раз.");
  return data as T;
}
export function fetchPriceHistory(cursor: string | null = null): Promise<PriceHistoryPage> {
  return fetch("/api/price/history" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), { cache: "no-store" }).then(response<PriceHistoryPage>);
}
export interface RestoredPrice { fileName: string; inserted: number; uploadedAt: string }
export function restorePrice(versionId: string, expectedVersionId: string | null): Promise<RestoredPrice> {
  return fetch("/api/price/history", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ versionId, expectedVersionId }) }).then(response<RestoredPrice>);
}
