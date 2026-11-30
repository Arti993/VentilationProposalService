import { expect, it } from "vitest";
import { parseHistoryCursor } from "./price-history";
it("preserves microsecond precision in history cursors",()=>{
 const at="2026-11-30T12:00:00.123456+00:00",id="438c8466-63a5-4c50-b56c-8d5288d31a03";
 expect(parseHistoryCursor(at+","+id)).toEqual({at,id});
 expect(parseHistoryCursor(null)).toEqual({at:null,id:null});
 for(const bad of ["", "bad,bad",at+",bad",at+","+id+",extra"])expect(()=>parseHistoryCursor(bad)).toThrow();
});
