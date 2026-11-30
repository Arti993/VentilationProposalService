export const PRICE_VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface PriceVersion {
  id: string; fileName: string; itemCount: number; createdAt: string;
  source: "upload" | "restore" | "baseline"; restoredFrom: string | null;
}
export interface PriceHistoryPage { versions: PriceVersion[]; activeVersionId: string | null; nextCursor: string | null }
export function parseHistoryCursor(cursor: string | null): { at: string | null; id: string | null } {
  if (cursor === null) return { at: null, id: null };
  const [at, id, extra] = cursor.split(",");
  if (extra || !at || !id || !PRICE_VERSION_ID.test(id) || !/^\d{4}-\d\d-\d\dT/.test(at) || !Number.isFinite(Date.parse(at))) throw new Error("Некорректная страница истории.");
  return { at, id };
}
