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

it("exports English report and quotation with original customer data and ruble prices", async () => {
 const { buildProposalDocx, proposalFileName } = await import("../proposal/docx");
 const report = (await mammoth.extractRawText({ buffer: await buildEstimateReport(session, "en") })).value;
 expect(report).toContain("Estimate"); expect(report).toContain("RUB");
 expect(report).toContain("123.45"); expect(report).toContain("246.90");
 expect(report).not.toMatch(/99.?999/); expect(report).not.toContain("Итог"); expect(report).not.toContain("Позиций");
 expect(report).toContain("Смета.xlsx"); expect(report).toContain("Воздуховод");
 const proposal = (await mammoth.extractRawText({ buffer: await buildProposalDocx({session,locale:"en",customer:"ООО Заказчик"}) })).value;
 expect(proposal).toContain("RUB"); expect(proposal).toContain("246.90");
 expect(proposal).toContain("ООО Заказчик"); expect(proposal).toContain("Воздуховод");
 expect(proposal).not.toContain("Коммерческое предложение"); expect(proposal).not.toContain("Требует уточнения");
 expect(proposalFileName("123", "en")).toBe("Quotation-123.docx");
});

it("contains no Russian product-owned text in English documents", async () => {
 const {buildProposalDocx}=await import("../proposal/docx");
 const english={...session,name:"customer.xlsx",positions:session.positions.map((p,i)=>({...p,name:"Customer item "+i}))};
 for(const buffer of [await buildEstimateReport(english,"en"),await buildProposalDocx({session:english,locale:"en",customer:"Customer Ltd"})]) {
  const {value}=await mammoth.extractRawText({buffer}); expect(value).not.toMatch(/[А-Яа-яЁё]/);
 }
});
