import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  model: vi.fn(),
  structured: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("@/lib/llm/client", () => ({
  createChatModel: m.model,
  DEFAULT_RESOLVER_MODEL: "test-resolver",
}));
import { extractDictatedEstimate } from "./estimate";
const preview = {
  rows: [{ name: "Воздуховод 315", qty: 10, unit: "м.п.", note: "" }],
  warnings: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  m.model.mockReturnValue({ withStructuredOutput: m.structured });
  m.structured.mockReturnValue({ invoke: m.invoke });
  m.invoke.mockResolvedValue(preview);
});
it("extracts rows with a deadline, zero retries and separate untrusted human input", async () => {
  const text = "Воздуховод триста пятнадцать, десять метров";
  expect(
    await extractDictatedEstimate(text, new AbortController().signal),
  ).toEqual(preview);
  expect(m.model).toHaveBeenCalledWith(
    expect.objectContaining({ maxRetries: 0, timeoutMs: 25000 }),
  );
  const [messages, options] = m.invoke.mock.calls[0];
  expect(messages[0]._getType()).toBe("system");
  expect(messages[1]._getType()).toBe("human");
  expect(messages[1].content).toBe(text);
  expect(options.signal).toBeInstanceOf(AbortSignal);
});
it("refuses invented pricing fields or invalid quantities from the model", async () => {
  for (const row of [
    { ...preview.rows[0], price: 1 },
    { ...preview.rows[0], qty: -5 },
  ]) {
    m.invoke.mockResolvedValue({ rows: [row], warnings: [] });
    await expect(
      extractDictatedEstimate("text", new AbortController().signal),
    ).rejects.toThrow();
  }
});
