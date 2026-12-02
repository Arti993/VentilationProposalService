import { positionReason } from "../../shared/lib/position-reason.ts";
import type { Locale } from "../../shared/i18n/config.ts";
import { makeTranslator } from "../../shared/i18n/messages.ts";
import {
  Document, Packer, Paragraph, Table, TableRow, TableCell,
  TextRun, WidthType, PageOrientation,
} from "docx";
import type { EstimateSession } from "../../entities/estimate/model/types.ts";
import { STATUS_STYLES } from "../../entities/estimate/model/status.ts";

/** Complete saved results, including positions that could not be priced. */
export async function buildEstimateReport(session: EstimateSession, locale: Locale = "ru"): Promise<Buffer> {
  const t = makeTranslator(locale);
  const formatter = new Intl.NumberFormat(locale === "en" ? "en-US" : "ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (value: number | undefined) => value === undefined ? "—" : formatter.format(value) + (locale === "en" ? " RUB" : " ₽");
  const cell = (value: string, bold = false) => new TableCell({
    children: value.split("\n").map(text => new Paragraph({
      children: [new TextRun({ text, bold, size: 18, font: "Calibri" })],
    })),
  });
  const rows = [
    new TableRow({
      tableHeader: true,
      children: ["№", "Позиция", "Количество", "Ед.", "Результат", "Цена", "Сумма"].map(s => cell(t(s), true)),
    }),
    ...session.positions.map(p => new TableRow({ children: [
      String(p.posNo),
      [p.name, p.matchedName && p.matchedName !== p.name ? t("По прайсу: ") + p.matchedName : "", t(positionReason(p.reason))].filter(Boolean).join("\n"),
      String(p.qty), t(p.unit ?? "—"), t(STATUS_STYLES[p.status]?.label ?? "Требует проверки"),
      money(p.status === "priced" ? p.unitPrice : undefined),
      money(p.status === "priced" ? p.total : undefined),
    ].map(s => cell(s)) })),
  ];
  const date = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ru-RU", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Moscow",
  }).format(new Date(session.loadedAt));
  const doc = new Document({
    title: t("Отчёт по проверке сметы"),
    description: session.name,
    sections: [{
      properties: { page: {
        size: { orientation: PageOrientation.LANDSCAPE },
        margin: { top: 720, bottom: 720, left: 720, right: 720 },
      } },
      children: [
        new Paragraph({
          children: [new TextRun({ text: t("Отчёт по проверке сметы"), bold: true, size: 32, font: "Calibri" })],
          spacing: { after: 200 },
        }),
        new Paragraph({ text: session.name }),
        new Paragraph({ text: t("Дата проверки: ") + date + t(" (МСК)") }),
        new Paragraph({
          text: t(`Позиций: ${session.stats.total}. С ценой: ${session.stats.priced}. Требуют внимания: ${session.stats.attention}.`),
          spacing: { after: 160 },
        }),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
        new Paragraph({
          children: [new TextRun({ text: t("Итог по позициям с ценой: ") + money(session.stats.totalSum), bold: true, size: 22 })],
          spacing: { before: 200 },
        }),
        new Paragraph({
          text: t("В отчёте сохранены результаты проверки. Позиции без цены требуют уточнения и не включены в итог."),
          spacing: { before: 120 },
        }),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}
