import { expect, it } from "vitest";
import {
  dictatedOutputSchema,
  dictatedEstimateFile,
  type DictatedRow,
} from "./dictated-estimate";
import { normalizeUnit } from "@/lib/estimate/parse";
import { parseExcel } from "@/lib/estimate/binary";
const row: DictatedRow = {
  name: 'Переход 400/355, "усиленный"',
  qty: 2.5,
  unit: "шт",
  note: "",
};
it("preserves dimensions, quoted names, decimal quantities and units through the real upload parser", async () => {
  const file = await dictatedEstimateFile(
    [row, { name: "Воздуховод 315", qty: 10, unit: "м.п.", note: "" }],
    "Test / quote",
  );
  const parsed = await parseExcel(await file.arrayBuffer());
  expect(
    parsed.map(({ name, qty, unit }) => ({
      name,
      qty,
      unit: normalizeUnit(unit),
    })),
  ).toEqual([
    { name: row.name, qty: 2.5, unit: "шт" },
    { name: "Воздуховод 315", qty: 10, unit: "м.п." },
  ]);
  expect(file.name).not.toContain("/");
});
it("requires explicitly reviewed quantities and units instead of silently assuming one", async () => {
  for (const changed of [
    { qty: null },
    { qty: 0 },
    { qty: -1 },
    { unit: null },
  ])
    await expect(
      dictatedEstimateFile([{ ...row, ...changed }], "Test"),
    ).rejects.toThrow();
});
it("rejects price fields and multi-line item names in model output", () => {
  const input = { rows: [row], warnings: [] };
  expect(dictatedOutputSchema.safeParse(input).success).toBe(true);
  expect(
    dictatedOutputSchema.safeParse({ ...input, rows: [{ ...row, price: 1 }] })
      .success,
  ).toBe(false);
  expect(
    dictatedOutputSchema.safeParse({
      ...input,
      rows: [{ ...row, name: "Воздуховод\n315" }],
    }).success,
  ).toBe(false);
});
