export interface SavedEstimate {
  id: string;
  name: string;
  createdAt: string;
  totalSum: number;
  totalCount: number;
  pricedCount: number;
  attentionCount: number;
}

export interface EstimateHistoryPage {
  estimates: SavedEstimate[];
  nextCursor: string | null;
}

export function estimateHistoryQuery(url: URL) {
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length > 100) throw new Error("Введите не более 100 символов.");
  const cursor = url.searchParams.get("cursor");
  if (cursor === null) return { q, at: null, id: null };
  const [at, id, extra] = cursor.split(",");
  // Keep the original microseconds: Date.toISOString() would skip rows on pagination.
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
  if (cursor.length > 180 || extra !== undefined || !at || !iso.test(at) ||
      !Number.isFinite(Date.parse(at)) || !id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) {
    throw new Error("Некорректная страница истории.");
  }
  return { q, at, id };
}
