import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
 actor: { orgId: "org-a", isAnonymous: false } as { orgId: string; isAnonymous: boolean } | null,
 list: vi.fn(), session: vi.fn(), report: vi.fn(),
}));
vi.mock("@/lib/auth/guard", () => ({ getActor: async () => mock.actor }));
vi.mock("@/db/repositories/estimateHistory", () => ({ listEstimates: mock.list }));
vi.mock("@/db/repositories/sessions", () => ({ getSession: mock.session }));
vi.mock("@/lib/estimate/report", () => ({ buildEstimateReport: mock.report }));
import { GET } from "./route";
import { GET as download } from "./[id]/report/route";
const request = (q = "") => new Request("https://app.example/api/estimates" + q);
const context = { params: Promise.resolve({ id: "estimate-a" }) };
beforeEach(() => {
 vi.clearAllMocks(); mock.actor = { orgId: "org-a", isAnonymous: false };
 mock.list.mockResolvedValue({ estimates: [], nextCursor: null });
 mock.session.mockResolvedValue({ name: "Проверка.xlsx", stats: { priced: 0 } });
 mock.report.mockResolvedValue(Buffer.from("docx"));
});
it("denies history and reports to guests, anonymous and demo users", async () => {
 for (const actor of [null, { orgId: "org-a", isAnonymous: true }, { orgId: "org_demo", isAnonymous: false }, { orgId: "", isAnonymous: false }]) {
  mock.actor = actor;
  expect((await GET(request())).status).toBe(401);
  expect((await download(request(), context)).status).toBe(401);
 }
 expect(mock.list).not.toHaveBeenCalled(); expect(mock.session).not.toHaveBeenCalled();
});
it("uses the session organization, validates pagination and disables caching", async () => {
 const response = await GET(request("?orgId=foreign&q=  Смета  "));
 expect(mock.list).toHaveBeenCalledWith("org-a", { q: "Смета", at: null, id: null });
 expect(response.headers.get("cache-control")).toContain("no-store");
 expect((await GET(request("?cursor=invalid"))).status).toBe(400);
 expect((await GET(request("?q=" + "x".repeat(101)))).status).toBe(400);
});
it("returns 404 for foreign/missing reports and exports saved data even without prices", async () => {
 mock.session.mockResolvedValueOnce(null);
 expect((await download(request(), context)).status).toBe(404);
 expect(mock.session).toHaveBeenCalledWith("estimate-a", "org-a");
 expect(mock.report).not.toHaveBeenCalled();
 const response = await download(request(), context);
 expect(response.status).toBe(200);
 expect(response.headers.get("cache-control")).toContain("no-store");
 expect(response.headers.get("content-disposition")).toContain(encodeURIComponent("Отчёт_Проверка.docx"));
 expect(mock.report).toHaveBeenCalledWith({ name: "Проверка.xlsx", stats: { priced: 0 } }, "ru");
});
