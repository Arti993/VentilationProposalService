import { expect, it } from "vitest";
import mammoth from "mammoth";
import { buildEstimateReport } from "./report";
import type { EstimateSession } from "@entities/estimate/model/types";
const session: EstimateSession = {
 name: "Смета.xlsx", loadedAt: "2026-11-30T10:00:00Z",
 stats: { total: 2, priced: 1, notFound: 1, needsHuman: 0, offTopic: 0, attention: 1, totalSum: 246.9 },
 positions: [
  { posNo: 1, lineNo: 2, name: "Воздуховод", qty: 2, unit: "м", status: "priced", unitPrice: 123.45, total: 246.9 },
  { posNo: 2, lineNo: 3, name: "Неизвестная деталь", qty: 1, status: "not_found", unitPrice: 99999, total: 99999 },
 ],
};
it("includes all positions and only confirmed saved prices in a valid DOCX", async () => {
 const { value } = await mammoth.extractRawText({ buffer: await buildEstimateReport(session) });
 expect(value).toContain("Воздуховод"); expect(value).toContain("Неизвестная деталь");
 expect(value).toContain("Нет в прайсе"); expect(value).toMatch(/123[,.]45/); expect(value).toMatch(/246[,.]90/);
 expect(value).not.toMatch(/99.?999/); expect(value).toContain("30 нояб.");
});
it("exports an estimate with no confirmed prices", async () => {
 const { value } = await mammoth.extractRawText({ buffer: await buildEstimateReport({ ...session, positions: [session.positions[1]!], stats: { ...session.stats, total: 1, priced: 0, totalSum: 0 } }) });
 expect(value).toContain("Неизвестная деталь"); expect(value).toMatch(/0[,.]00/);
});
