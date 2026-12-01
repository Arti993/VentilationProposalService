import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { documentToken, readDocumentToken } from "./download";
const id = "d5115f00-b84e-4058-97c8-6de2a47d54ed",
  now = 1700000000000;
beforeEach(() =>
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    "test-only-signing-key-with-at-least-32-characters",
  ),
);
afterEach(() => vi.unstubAllEnvs());
it("binds a download to organization, document, language and expiry", () => {
  const token = documentToken(id, "OrgExact", "en", now);
  expect(readDocumentToken(token, id, now)?.org).toBe("OrgExact");
  expect(readDocumentToken(token, id, now)?.locale).toBe("en");
  expect(readDocumentToken(token, id, now + 300000)).toBeNull();
  expect(
    readDocumentToken(token, "55e89ffd-b4bf-416a-bfe3-91b793dfe15c", now),
  ).toBeNull();
});
it("rejects edited claims and signatures", () => {
  const token = documentToken(id, "own", "ru", now),
    [payload, signature] = token.split(".");
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  data.org = "foreign";
  expect(
    readDocumentToken(
      Buffer.from(JSON.stringify(data)).toString("base64url") + "." + signature,
      id,
      now,
    ),
  ).toBeNull();
  expect(
    readDocumentToken(payload + ".A" + signature.slice(1), id, now),
  ).toBeNull();
  for (const invalid of ["", "a.b.c", "-.-", "x".repeat(3000)])
    expect(readDocumentToken(invalid, id, now)).toBeNull();
});
it("fails closed without a production signing secret", () => {
  const token = documentToken(id, "own", "ru", now);
  vi.stubEnv("BETTER_AUTH_SECRET", "");
  expect(readDocumentToken(token, id, now)).toBeNull();
  expect(() => documentToken(id, "own")).toThrow();
});
