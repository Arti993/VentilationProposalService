import {expect,it} from "vitest";
import * as XLSX from "xlsx";
import {parseExcel} from "./binary";
import {parsePriceWorkbook} from "../price/parse";
it("reads English headers without confusing Name with the line number or price with quantity",async()=>{
 const workbook=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([["Name","Quantity","Unit","Unit price","Total"],["Round duct d315",2,"m",123.45,246.9]]),"Estimate");
 const bytes=XLSX.write(workbook,{type:"array",bookType:"xlsx"});
 const rows=await parseExcel(bytes);
 expect(rows).toHaveLength(1);expect(rows[0]?.name).toBe("Round duct d315");expect(rows[0]?.qty).toBe(2);
 const price=parsePriceWorkbook(bytes);
 expect(price.ok).toBe(true); if (!price.ok) throw new Error(price.error); expect(price.items[0]?.rawName).toContain("Round duct d315");expect(price.items[0]?.price).toBe(123.45);
});
