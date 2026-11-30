import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@neondatabase/serverless", () => ({ neon: () => ({ query: m.query }) }));
import { getSession } from "./sessions";
const head = { id:"saved",name:"large.xlsx",org_id:"org-a",retained:true,created_at:"2026-11-30T10:00:00Z",expires_at:"2025-01-01T00:00:00Z",total_sum:"123.45",total_count:1,priced_count:1,not_found_count:0,needs_human_count:0,off_topic_count:0 };
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("DATABASE_URL", "postgres://test.example/test"); });
it("reads retained expired snapshots over HTTP with exact numeric prices", async () => {
  m.query.mockResolvedValueOnce([head]).mockResolvedValueOnce([{pos_no:1,line_no:1,name:"Деталь",qty:"1.000",status:"priced",unit_price:"123.45",total:"123.45",confidence:"1.000",matched_name:null,reason:null,source:"deterministic",unit:null}]);
  const session=await getSession("saved","org-a");expect(session?.positions[0]?.unitPrice).toBe(123.45);
  expect(session?.loadedAt).toBe("2026-11-30T10:00:00.000Z");expect(m.query).toHaveBeenCalledTimes(2);
});
it("does not read positions for a foreign organization", async () => {
  m.query.mockResolvedValueOnce([head]);expect(await getSession("saved","org-b")).toBeNull();expect(m.query).toHaveBeenCalledTimes(1);
});
it("hides an incomplete save and removes only expired temporary snapshots", async () => {
  m.query.mockResolvedValueOnce([head]).mockResolvedValueOnce([]);expect(await getSession("saved","org-a")).toBeNull();
  m.query.mockResolvedValueOnce([{...head,retained:false}]).mockResolvedValueOnce([]);
  expect(await getSession("saved","org-a")).toBeNull();expect(m.query.mock.calls.at(-1)?.[0]).toContain("not retained");
});
