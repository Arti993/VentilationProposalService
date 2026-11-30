import {
  Document, Packer, Paragraph, Table, TableRow, TableCell,
  TextRun, WidthType, PageOrientation,
} from "docx";
import type { EstimateSession } from "../../entities/estimate/model/types.ts";
import { STATUS_STYLES } from "../../entities/estimate/model/status.ts";

const formatter = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number | undefined) => value === undefined ? "—" : formatter.format(value) + " ₽";

/** Complete saved results, including positions that could not be priced. */
export async function buildEstimateReport(session: EstimateSession): Promise<Buffer> {
  const cell = (value: string, bold = false) => new TableCell({
    children: value.split("\n").map(text => new Paragraph({
      children: [new TextRun({ text, bold, size: 18, font: "Calibri" })],
    })),
  });
  const rows = [
    new TableRow({
      tableHeader: true,
      children: ["№", "Позиция", "Количество", "Ед.", "Результат", "Цена", "Сумма"].map(s => cell(s, true)),
    }),
    ...session.positions.map(p => new TableRow({ children: [
      String(p.posNo),
      [p.name, p.matchedName && p.matchedName !== p.name ? "По прайсу: " + p.matchedName : "", p.reason ?? ""].filter(Boolean).join("\n"),
      String(p.qty), p.unit ?? "—", STATUS_STYLES[p.status]?.label ?? "Требует проверки",
      money(p.status === "priced" ? p.unitPrice : undefined),
      money(p.status === "priced" ? p.total : undefined),
    ].map(s => cell(s)) })),
  ];
  const date = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Moscow",
  }).format(new Date(session.loadedAt));
  const doc = new Document({
    title: "Отчёт по проверке сметы",
    description: session.name,
    sections: [{
      properties: { page: {
        size: { orientation: PageOrientation.LANDSCAPE },
        margin: { top: 720, bottom: 720, left: 720, right: 720 },
      } },
      children: [
        new Paragraph({
          children: [new TextRun({ text: "Отчёт по проверке сметы", bold: true, size: 32, font: "Calibri" })],
          spacing: { after: 200 },
        }),
        new Paragraph({ text: session.name }),
        new Paragraph({ text: "Дата проверки: " + date + " (МСК)" }),
        new Paragraph({
          text: `Позиций: ${session.stats.total}. С ценой: ${session.stats.priced}. Требуют внимания: ${session.stats.attention}.`,
          spacing: { after: 160 },
        }),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
        new Paragraph({
          children: [new TextRun({ text: "Итог по позициям с ценой: " + money(session.stats.totalSum), bold: true, size: 22 })],
          spacing: { before: 200 },
        }),
        new Paragraph({
          text: "В отчёте сохранены результаты проверки. Позиции без цены требуют уточнения и не включены в итог.",
          spacing: { before: 120 },
        }),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}
