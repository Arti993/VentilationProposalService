import { beforeEach, afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ session: vi.fn(), build: vi.fn() }));
vi.mock("@/db/repositories/sessions", () => ({ getSession: m.session }));
vi.mock("@/lib/proposal/docx", () => ({
  buildProposalDocx: m.build,
  proposalFileName: () => "quote.docx",
}));
import { GET } from "./route";
import { documentToken } from "@/lib/mcp/download";
const id = "d5115f00-b84e-4058-97c8-6de2a47d54ed",
  ctx = { params: Promise.resolve({ id }) };
const request = (token: string) =>
  new Request(
    "https://example.test/api/mcp/proposals/" + id + "/download?token=" + token,
  );
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    "test-only-signing-key-with-at-least-32-characters",
  );
  m.session.mockResolvedValue({ positions: [{ status: "priced" }] });
  m.build.mockResolvedValue(Buffer.from("docx"));
});
afterEach(() => vi.unstubAllEnvs());
it("rejects invalid and expired links before reading business data", async () => {
  for (const token of ["", documentToken(id, "own", "ru", Date.now() - 400000)])
    expect((await GET(request(token), ctx)).status).toBe(404);
  expect(m.session).not.toHaveBeenCalled();
});
it("downloads only the signed organization without browser authentication", async () => {
  const response = await GET(request(documentToken(id, "ExactOrg", "en")), ctx);
  expect(response.status).toBe(200);
  expect(m.session).toHaveBeenCalledWith(id, "ExactOrg");
  expect(m.build).toHaveBeenCalledWith({
    session: expect.anything(),
    locale: "en",
  });
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("content-type")).toContain("wordprocessingml");
});
it("hides missing quotes and refuses to generate invented prices", async () => {
  m.session.mockResolvedValue(null);
  expect((await GET(request(documentToken(id, "own")), ctx)).status).toBe(404);
  m.session.mockResolvedValue({ positions: [] });
  expect((await GET(request(documentToken(id, "own")), ctx)).status).toBe(422);
  expect(m.build).not.toHaveBeenCalled();
});
