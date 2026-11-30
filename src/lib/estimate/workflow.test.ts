import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ get: vi.fn(), sql: vi.fn(), finish: vi.fn(), fail: vi.fn(), rows: vi.fn(), prepare: vi.fn() }));
vi.mock("../../db/repositories/estimateJobs.ts", () => ({ getJob: mock.get, jobSql: () => mock.sql, finishJob: mock.finish, markJobFailed: mock.fail }));
vi.mock("./prepare.ts", () => ({ prepareEstimateRows: mock.prepare }));
vi.mock("../matcher/hybrid.ts", () => ({ processRows: mock.rows }));
import { prepareJob, processJobBatch, completeJob, estimateWorkflow } from "./workflow";
const base = { id: "job", orgId: "org-a", name: "test.xlsx", attempt: 1, status: "processing", prepared: true, completedBatch: 0, processed: 0, total: 1,
  input: { rows: [{ name: "Деталь 315", qty: 2, lineNo: 2 }], price: [] }, pending: [0], results: {}, createdAt: "2026-11-30T10:00:00Z" };
beforeEach(() => { vi.clearAllMocks(); mock.sql.mockResolvedValue([]); mock.get.mockResolvedValue({ ...base }); });
it("skips already persisted batches without another model call", async () => {
  mock.get.mockResolvedValue({ ...base, completedBatch: 3 });
  await processJobBatch("job", 1, 0);
  expect(mock.rows).not.toHaveBeenCalled(); expect(mock.sql).not.toHaveBeenCalled();
});
it("rejects stale attempts before processing or saving data", async () => {
  await expect(processJobBatch("job", 2, 0)).rejects.toThrow("INACTIVE");
  expect(mock.rows).not.toHaveBeenCalled();
});
it("reactivates a prepared failed job on retry without clearing previous results", async () => {
  mock.get.mockResolvedValue({ ...base, status: "queued", attempt: 2, processed: 5 });
  await expect(prepareJob("job", 2)).resolves.toEqual({ pending: 1 });
  expect(mock.sql).toHaveBeenCalled(); expect(mock.rows).not.toHaveBeenCalled();
});
it("does not publish an incomplete estimate", async () => {
  await expect(completeJob("job", 1)).rejects.toThrow("INCOMPLETE"); expect(mock.finish).not.toHaveBeenCalled();
});
it("records terminal failure after the failing step exhausts retries", async () => {
  mock.get.mockRejectedValue(new Error("Database unavailable"));
  await expect(estimateWorkflow("job", 1)).rejects.toThrow("Database unavailable");
  expect(mock.fail).toHaveBeenCalledWith("job", 1);
});
