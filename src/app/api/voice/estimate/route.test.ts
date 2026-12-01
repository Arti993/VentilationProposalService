import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  actor: vi.fn(),
  consume: vi.fn(),
  extract: vi.fn(),
}));
vi.mock("@/lib/auth/guard", () => ({ getActor: m.actor }));
vi.mock("@/lib/limits/usage", () => ({
  consume: m.consume,
  clientKey: () => "ip",
}));
vi.mock("@/lib/voice/estimate", () => ({ extractDictatedEstimate: m.extract }));
import { POST } from "./route";
const input = { transcript: "Воздуховод триста пятнадцать, десять метров" };
const request = (
  body = JSON.stringify(input),
  headers: Record<string, string> = {},
) =>
  new Request("https://example.test/api/voice/estimate", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "Content-Type": "application/json",
      ...headers,
    },
    body,
  });
beforeEach(() => {
  vi.clearAllMocks();
  m.actor.mockResolvedValue({ userId: "user" });
  m.consume.mockResolvedValue({ allowed: true, remaining: 9 });
  m.extract.mockResolvedValue({
    rows: [{ name: "Воздуховод 315", qty: 10, unit: "м.п.", note: "" }],
    warnings: [],
  });
});
it("requires a session and same origin before paid extraction", async () => {
  expect(
    (await POST(request(undefined, { origin: "https://other.test" }))).status,
  ).toBe(403);
  m.actor.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  expect(m.extract).not.toHaveBeenCalled();
});
it("returns a preview without prices or a created proposal", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data.rows[0]).toMatchObject({ name: "Воздуховод 315", qty: 10 });
  expect(data).not.toHaveProperty("session");
  expect(data.rows[0]).not.toHaveProperty("price");
  expect(m.consume.mock.calls.map((c) => c[0].key)).toEqual([
    "voice:estimate:ip:ip",
    "voice:estimate:user:user",
  ]);
});
it("bounds body streams and transcript length without trusting Content-Length", async () => {
  expect((await POST(request("x".repeat(12001)))).status).toBe(413);
  expect(
    (await POST(request(JSON.stringify({ transcript: "x".repeat(2001) }))))
      .status,
  ).toBe(400);
  expect((await POST(request("{}"))).status).toBe(400);
  expect(m.extract).not.toHaveBeenCalled();
});
it("fails closed if counters are down or exhausted", async () => {
  for (const [limit, status] of [
    [{ allowed: true, remaining: -1 }, 503],
    [{ allowed: false, remaining: 0 }, 429],
  ] as const) {
    m.consume.mockResolvedValue(limit);
    expect((await POST(request())).status).toBe(status);
  }
  expect(m.extract).not.toHaveBeenCalled();
});
it("handles non-estimate speech and sanitizes provider errors", async () => {
  m.extract.mockResolvedValue({ rows: [], warnings: [] });
  expect((await POST(request())).status).toBe(422);
  m.extract.mockRejectedValue(new Error("secret credentials"));
  const response = await POST(request());
  expect(response.status).toBe(502);
  expect(JSON.stringify(await response.json())).not.toContain(
    "secret credentials",
  );
});
