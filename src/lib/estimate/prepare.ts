import type { EstimateRow } from "./parse.ts";
import type { PriceItem } from "../price/normalize.ts";
import { appliedSynonyms } from "../../db/repositories/matchFeedback.ts";
import { buildSynonymTable, rewriteWithSynonym } from "../matcher/synonyms.ts";

export async function prepareEstimateRows(rows: Omit<EstimateRow, "raw">[], price: PriceItem[], orgId: string): Promise<Omit<EstimateRow, "raw">[]> {
  let rowsForMatch = rows;
  try {
    const synonyms = await appliedSynonyms(orgId);
    if (synonyms.length > 0) {
      const table = buildSynonymTable(synonyms);

      /**
       * Конфликтующие формулировки исключены из словаря. Логируем их
       * явно: иначе менеджеры, подтвердившие разные позиции по одной
       * фразе, никогда не узнают, что их разбор не работает.
       *
       * Чинить это должен человек (решить, кто прав), а не код: понять,
       * чей разбор вернее, у нас нет способа.
       */
      if (table.conflicts.length > 0) {
        console.warn(
          `[estimate] синонимы: ${table.conflicts.length} конфликт(ов) — ` +
            table.conflicts
              .map((c) => `«${c.phrase}» → ${c.codes.join(" / ")}`)
              .join("; "),
        );
      }

      const names = new Map(price.map((p) => [p.id, p.rawName]));
      /**
       * Размеры позиций нужны, чтобы не дублировать их в названии.
       * Без этой карты строка «Воздуховод спиральный 315» превращалась в
       * «Воздуховод спирально-навивной 315, м.п. 315», и разбор принимал
       * второй «315» за количество.
       */
      const dims = new Map(price.map((p) => [p.id, p.dims]));

      let rewritten = 0;
      rowsForMatch = rows.map((r) => {
        const { text, code } = rewriteWithSynonym(r.name, table, names, dims);
        if (code && text !== r.name) {
          rewritten += 1;
          return { ...r, name: text };
        }
        return r;
      });

      if (rewritten > 0) {
        console.log(`[estimate] синонимы: переписано ${rewritten} из ${rows.length}`);
      }
    }
  } catch (e) {
    // Не падаем: смета важнее словаря
    console.error(
      "[estimate] синонимы недоступны:",
      e instanceof Error ? e.message : e,
    );
  }

  return rowsForMatch;
}
