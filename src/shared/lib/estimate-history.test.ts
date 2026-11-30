import { expect, it } from "vitest";
import { estimateHistoryQuery } from "./estimate-history";
it("preserves microseconds in the next-page cursor", () => {
  const cursor = "2026-11-30T10:00:00.123456Z,estimate-a";
  expect(estimateHistoryQuery(new URL("https://test/?cursor=" + cursor))).toEqual({ q: "", at: "2026-11-30T10:00:00.123456Z", id: "estimate-a" });
});
it("rejects malformed cursors before querying the database", () => {
  for (const cursor of ["", "bad", "2026-11-30T10:00:00Z,id,extra", "2026-11-30T10:00:00Z,id,", "2026-11-30T10:00:00Z,../../secret", "2026-11-30T10:00:00Z garbage,id"]) {
    expect(() => estimateHistoryQuery(new URL("https://test/?cursor=" + encodeURIComponent(cursor)))).toThrow();
  }
});
