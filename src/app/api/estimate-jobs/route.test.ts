import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ actor: { orgId: "org-a", isAnonymous: false } as { orgId: string; isAnonymous: boolean } | null,
  get: vi.fn(), list: vi.fn(), retry: vi.fn(), dispatch: vi.fn(), result: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ getActor: async () => m.actor }));
vi.mock("@/db/repositories/estimateJobs", () => ({ getJob: m.get, listJobs: m.list, retryJob: m.retry }));
vi.mock("@/lib/estimate/queue", () => ({ publicJob: (j: unknown) => j, reconcileJob: async (j: unknown) => j, dispatchJob: m.dispatch }));
vi.mock("@/db/repositories/sessions", () => ({ getSession: m.result }));
import { GET as list } from "./route";
import { GET } from "./[id]/route";
import { POST } from "./[id]/retry/route";
import { GET as result } from "./[id]/result/route";
const id = "438c8466-63a5-4c50-b56c-8d5288d31a03";
const context = { params: Promise.resolve({ id }) };
const req = (origin = "https://app.example") => new Request("https://app.example/api/estimate-jobs/"+id, { method: "POST", headers: { origin } });
beforeEach(() => { vi.clearAllMocks(); m.actor = { orgId: "org-a", isAnonymous: false }; m.list.mockResolvedValue([]); m.get.mockResolvedValue(null); });
it("denies all job endpoints to guests, anonymous and demo users", async () => {
  for (const actor of [null, { orgId: "org-a", isAnonymous: true }, { orgId: "org_demo", isAnonymous: false }]) {
    m.actor = actor;
    expect((await list()).status).toBe(401); expect((await GET(req(), context)).status).toBe(401);
    expect((await POST(req(), context)).status).toBe(401); expect((await result(req(), context)).status).toBe(401);
  }
  expect(m.get).not.toHaveBeenCalled(); expect(m.list).not.toHaveBeenCalled();
});
it("scopes reads to the authenticated organization and hides foreign job IDs", async () => {
  expect((await GET(req(), context)).status).toBe(404);
  expect(m.get).toHaveBeenCalledWith(id, "org-a", false);
  const response = await list(); expect(response.headers.get("cache-control")).toContain("no-store");
  expect(m.list).toHaveBeenCalledWith("org-a");
});
it("blocks cross-origin retries and never returns unfinished reports", async () => {
  expect((await POST(req("https://other.example"), context)).status).toBe(403);
  expect(m.retry).not.toHaveBeenCalled();
  m.get.mockResolvedValue({ status: "processing" });
  expect((await result(req(), context)).status).toBe(409); expect(m.result).not.toHaveBeenCalled();
});
