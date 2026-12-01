import { z } from "zod";
export const DICTATION_UNITS = [
  "м.п.",
  "шт",
  "м²",
  "компл",
  "уп",
  "кг",
  "т",
] as const;
const name = z
  .string()
  .trim()
  .min(3)
  .max(300)
  .refine((value) => !/[\r\n\t]/.test(value), "One line per item");
export const dictatedRowSchema = z
  .object({
    name,
    qty: z.number().finite().positive().max(1000000).nullable(),
    unit: z.enum(DICTATION_UNITS).nullable(),
    note: z.string().max(300),
  })
  .strict();
export const dictatedOutputSchema = z
  .object({
    rows: z.array(dictatedRowSchema).max(30),
    warnings: z.array(z.string().max(300)).max(8),
  })
  .strict();
export type DictatedRow = z.infer<typeof dictatedRowSchema>;
export const confirmedRowsSchema = z
  .array(
    z
      .object({
        name,
        qty: z.number().finite().positive().max(1000000),
        unit: z.enum(DICTATION_UNITS),
      })
      .strict(),
  )
  .min(1)
  .max(30);
/** Use the existing XLSX upload pipeline, preserving edited names, quantities and units exactly. */
export async function dictatedEstimateFile(rows: DictatedRow[], title: string) {
  const confirmed = confirmedRowsSchema.parse(
    rows.map(({ name, qty, unit }) => ({ name, qty, unit })),
  );
  const xlsx = await import("xlsx");
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(
    workbook,
    xlsx.utils.aoa_to_sheet([
      ["Наименование", "Количество", "Ед."],
      ...confirmed.map((row) => [row.name, row.qty, row.unit]),
    ]),
    "Estimate",
  );
  const buffer = xlsx.write(workbook, { bookType: "xlsx", type: "array" });
  const filename =
    title
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .trim()
      .slice(0, 100) || "Voice estimate";
  return new File([buffer], filename + ".xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
