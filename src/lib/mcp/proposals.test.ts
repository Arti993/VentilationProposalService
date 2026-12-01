import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  session: vi.fn(),
  job: vi.fn(),
  queue: vi.fn(),
  reconcile: vi.fn(),
  consume: vi.fn(),
  match: vi.fn(),
  prepare: vi.fn(),
  url: vi.fn(),
}));
vi.mock("@/db/repositories/price", () => ({ loadPrice: m.load }));
vi.mock("@/db/repositories/sessions", () => ({
  getSession: m.session,
  saveSession: m.save,
}));
vi.mock("@/db/repositories/estimateJobs", () => ({ getJob: m.job }));
vi.mock("@/lib/estimate/queue", () => ({
  queueEstimate: m.queue,
  reconcileJob: m.reconcile,
  publicJob: (j: unknown) => j,
}));
vi.mock("@/lib/estimate/prepare", () => ({ prepareEstimateRows: m.prepare }));
vi.mock("@/lib/matcher/hybrid", () => ({ processRows: m.match }));
vi.mock("@/lib/limits/usage", () => ({ consume: m.consume }));
vi.mock("./download", () => ({ documentUrl: m.url }));
import { createProposal, proposalStatus, exportProposal } from "./proposals";
const id = "d5115f00-b84e-4058-97c8-6de2a47d54ed",
  args = {
    name: "Test quote",
    text: "Воздуховод 315;2;м",
    locale: "ru" as const,
    request_id: id,
  };
beforeEach(() => {
  vi.clearAllMocks();
  m.consume.mockResolvedValue({ allowed: true, remaining: 9 });
  m.queue.mockResolvedValue({ id, status: "queued", total: 1 });
  m.session.mockResolvedValue(null);
  m.job.mockResolvedValue(null);
  m.url.mockReturnValue("https://example.test/download");
  m.load.mockResolvedValue([]);
  m.prepare.mockImplementation(async (rows) => rows);
  m.match.mockResolvedValue([]);
  m.save.mockResolvedValue(undefined);
});
it("queues a personal quote with an exact organization and stable retry ID", async () => {
  const response = await createProposal("OrgExact", args);
  expect(response.isError).not.toBe(true);
  expect(m.queue).toHaveBeenCalledWith(
    args.name,
    expect.any(Array),
    { orgId: "OrgExact", userId: null },
    id,
    "ru",
  );
  expect(m.consume).toHaveBeenCalledWith({
    action: "upload",
    scope: "org",
    key: "mcp:create:OrgExact",
  });
  expect(m.match).not.toHaveBeenCalled();
});
it("blocks paid work if quota storage is unavailable or limit reached", async () => {
  for (const limit of [
    { allowed: true, remaining: -1 },
    { allowed: false, remaining: 0 },
  ]) {
    m.consume.mockResolvedValue(limit);
    expect((await createProposal("own", args)).isError).toBe(true);
  }
  expect(m.queue).not.toHaveBeenCalled();
});
it("bounds demonstration work and never invokes the paid resolver", async () => {
  expect(
    (
      await createProposal("org_demo", {
        ...args,
        text: Array(21).fill(args.text).join("\n"),
      })
    ).isError,
  ).toBe(true);
  await createProposal("org_demo", args);
  expect(m.match).toHaveBeenCalledWith(expect.any(Array), [], {
    useLlm: false,
    locale: "ru",
  });
  expect(m.save).toHaveBeenCalledWith(
    expect.any(String),
    expect.anything(),
    { orgId: "org_demo", userId: null },
    expect.any(Number),
  );
  expect(m.queue).not.toHaveBeenCalled();
});
it("reads status only inside the token organization and hides foreign IDs", async () => {
  expect((await proposalStatus("own", id)).isError).toBe(true);
  expect(m.session).toHaveBeenCalledWith(id, "own");
  expect(m.job).toHaveBeenCalledWith(id, "own", false);
  m.job.mockResolvedValue({ id, status: "queued" });
  m.reconcile.mockResolvedValue({ id, status: "processing", processed: 2 });
  expect((await proposalStatus("own", id)).structuredContent).toMatchObject({
    status: "processing",
    processed: 2,
  });
});
it("issues no download link for foreign or unpriced quotes", async () => {
  expect((await exportProposal("own", id, "en")).isError).toBe(true);
  m.session.mockResolvedValue({ positions: [{ status: "not_found" }] });
  expect((await exportProposal("own", id, "en")).isError).toBe(true);
  expect(m.url).not.toHaveBeenCalled();
  m.session.mockResolvedValue({ positions: [{ status: "priced" }] });
  const result = await exportProposal("own", id, "en");
  expect(m.url).toHaveBeenCalledWith(id, "own", "en");
  expect(result.structuredContent).toMatchObject({ expiresInSeconds: 300 });
});
it("does not expose internal provider or database errors", async () => {
  m.queue.mockRejectedValue(new Error("secret credentials"));
  const response = await createProposal("own", args);
  expect(response.isError).toBe(true);
  expect(JSON.stringify(response)).not.toContain("secret credentials");
});
