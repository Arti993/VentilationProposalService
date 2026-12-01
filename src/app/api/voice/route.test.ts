import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  actor: vi.fn(),
  consume: vi.fn(),
  transcribe: vi.fn(),
}));
vi.mock("@/lib/auth/guard", () => ({ getActor: m.actor }));
vi.mock("@/lib/limits/usage", () => ({
  clientKey: () => "test-ip",
  consume: m.consume,
}));
vi.mock("@/lib/voice/transcribe", async (original) => ({...await original<typeof import("@/lib/voice/transcribe")>(), transcribe: m.transcribe }));
import { POST } from "./route";
import { encodeVoice, VOICE_BYTES } from "@shared/lib/voice";
const audio = () => encodeVoice(new Float32Array(16000).fill(0.1));
function request(bytes = audio(), headers: Record<string, string> = {}) {
  return new Request("https://example.test/api/voice", {
    method: "POST",
    headers: {
      origin: "https://example.test",
      "Content-Type": "audio/wav",
      ...headers,
    },
    body: new Blob([new Uint8Array(bytes)]),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  m.actor.mockResolvedValue({ userId: "user" });
  m.consume.mockResolvedValue({ allowed: true, remaining: 11 });
  m.transcribe.mockResolvedValue("Какие отводы есть в прайсе?");
});
it("requires a session and same-origin request before using the provider", async () => {
  expect(
    (await POST(request(audio(), { origin: "https://other.test" }))).status,
  ).toBe(403);
  m.actor.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  expect(m.transcribe).not.toHaveBeenCalled();
});
it("accepts bounded audio and returns a draft without asking the assistant", async () => {
  const r = await POST(request());
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({
    ok: true,
    text: "Какие отводы есть в прайсе?",
  });
  expect(m.consume.mock.calls.map((c) => c[0].key)).toEqual([
    "voice:ip:test-ip",
    "voice:user:user",
  ]);
});
it("fails closed if the rate-limit store is unavailable", async () => {
  m.consume.mockResolvedValue({ allowed: true, remaining: -1 });
  expect((await POST(request())).status).toBe(503);
  expect(m.transcribe).not.toHaveBeenCalled();
});
it("respects quotas without sending audio", async () => {
  m.consume.mockResolvedValue({ allowed: false, remaining: 0 });
  expect((await POST(request())).status).toBe(429);
  expect(m.transcribe).not.toHaveBeenCalled();
});
it("bounds streams without Content-Length and validates the recording", async () => {
  expect((await POST(request(new Uint8Array(VOICE_BYTES + 1)))).status).toBe(
    413,
  );
  expect((await POST(request(new Uint8Array(100)))).status).toBe(400);
  expect(
    (
      await POST(
        request(audio(), { "Content-Type": "application/octet-stream" }),
      )
    ).status,
  ).toBe(415);
  expect(m.transcribe).not.toHaveBeenCalled();
});
it("does not leak provider errors or credentials", async () => {
  m.transcribe.mockRejectedValue(new Error("provider-secret"));
  const r = await POST(request());
  expect(r.status).toBe(502);
  expect(JSON.stringify(await r.json())).not.toContain("provider-secret");
});

it("rejects empty or excessive provider transcripts without creating a message", async () => {
  for (const text of ["", "x".repeat(2001)]) {
    m.transcribe.mockResolvedValue(text);
    expect((await POST(request())).status).toBe(422);
  }
});
it("localizes API errors for the English interface", async () => {
  m.consume.mockResolvedValue({ allowed: false, remaining: 0 });
  const response = await POST(request(audio(), { "x-app-locale": "en" }));
  expect(response.status).toBe(429);
  expect((await response.json()).error).toBe(
    "Voice input limit reached. Please try again later.",
  );
});
