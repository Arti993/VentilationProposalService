import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
const claims = z
  .object({
    v: z.literal(1),
    id: z.string().uuid(),
    org: z.string().min(1).max(200),
    exp: z.number().int(),
    locale: z.enum(["ru", "en"]),
  })
  .strict();
function signature(payload: string) {
  const key = process.env.BETTER_AUTH_SECRET;
  if (!key || key.length < 32) throw new Error("Document signing unavailable");
  return createHmac("sha256", key)
    .update("mcp-document/v1:" + payload)
    .digest();
}
export function documentToken(
  id: string,
  org: string,
  locale: "ru" | "en" = "ru",
  now = Date.now(),
) {
  const data = claims.parse({
    v: 1,
    id,
    org,
    locale,
    exp: Math.floor(now / 1000) + 300,
  });
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return payload + "." + signature(payload).toString("base64url");
}
export function readDocumentToken(token: string, id: string, now = Date.now()) {
  try {
    if (token.length > 2048) return null;
    const parts = token.split(".");
    if (parts.length !== 2 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p)))
      return null;
    const expected = signature(parts[0]),
      actual = Buffer.from(parts[1], "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(expected, actual))
      return null;
    const data = claims.parse(
      JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")),
    );
    if (
      data.id !== id ||
      data.exp <= Math.floor(now / 1000) ||
      data.exp > Math.floor(now / 1000) + 300
    )
      return null;
    return data;
  } catch {
    return null;
  }
}
export function documentUrl(
  id: string,
  org: string,
  locale: "ru" | "en" = "ru",
) {
  const base = new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      "https://ventilation-proposal-service.vercel.app",
  );
  if (
    base.protocol !== "https:" &&
    !(
      base.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(base.hostname)
    )
  )
    throw new Error("Document URL unavailable");
  return new URL(
    `/api/mcp/proposals/${id}/download?token=${documentToken(id, org, locale)}`,
    base,
  ).toString();
}
