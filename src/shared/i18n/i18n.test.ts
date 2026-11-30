import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { detectLocale, localizedPath, requestLocale } from "./config";
import { translateText } from "./messages";
import { withLocalizedResponse } from "./api";
import { middleware } from "../../middleware";
describe("language selection", () => {
 it("uses the agreed countries and respects saved selection", () => {
  for (const country of ["RU", "BY", "KZ", "KG"]) expect(detectLocale(country)).toBe("ru");
  for (const country of ["US", "DE", "AM", "UZ", "UA"]) expect(detectLocale(country)).toBe("en");
  expect(detectLocale("US", "ru")).toBe("ru"); expect(detectLocale("RU", "en")).toBe("en");
  expect(detectLocale(null, null, "de, en-US;q=0.9,ru;q=0.3")).toBe("en");
  expect(detectLocale(null, null, "en;q=0,ru;q=0.4")).toBe("ru");
  expect(detectLocale(null)).toBe("ru");
 });
 it("redirects legacy links with query strings and does not cache geo redirects", () => {
  const response = middleware(new NextRequest("https://example.com/app?test=1", {headers:{"x-vercel-ip-country":"DE"}}));
  expect(response.headers.get("location")).toBe("https://example.com/en/app?test=1");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const localized = middleware(new NextRequest("https://example.com/ru/app", {headers:{"x-vercel-ip-country":"US"}}));
  expect(localized.headers.get("location")).toBeNull();
  expect(localized.cookies.get("kp_locale")?.value).toBe("ru");
 });
 it("keeps infrastructure URLs and replaces only the locale prefix", () => {
  expect(localizedPath("/ru/app?id=1#total", "en")).toBe("/en/app?id=1#total");
  for (const path of ["/api/auth/session", "/.well-known/workflow/v1/flow", "https://example.com", "//example.com", "#total"]) expect(localizedPath(path,"en")).toBe(path);
  expect(requestLocale(new Request("https://example.com/api", {headers:{cookie:"kp_locale=en", "x-vercel-ip-country":"RU"}}))).toBe("en");
 });
});
it("translates dynamic messages with real values and retains whitespace", () => {
 expect(translateText("Обработано 216 из 5000 позиций", "en")).toBe("Processed 216 of 5000 items");
 expect(translateText("  Позиций  ", "en")).toBe("  Items  ");
 expect(translateText("КП-2026-11-30.docx", "en")).toBe("Quotation-2026-11-30.docx");
 expect(translateText("Обработано 216 из 5000 позиций", "ru")).toBe("Обработано 216 из 5000 позиций");
});
it("localizes errors without changing uploaded names, content, or prices", async () => {
 const handler = withLocalizedResponse(async (_request: Request, _context: unknown) => Response.json({ error:"Смета не найдена.", name:"Смета не найдена.", positions:[{name:"Воздуховод",unitPrice:123.45,total:246.9}], content:"Данные клиента" }, {status:404}));
 const response = await handler(new Request("https://example.com/api", {headers:{cookie:"kp_locale=en"}}), undefined);
 const data = await response.json();
 expect(response.status).toBe(404); expect(response.headers.get("Content-Language")).toBe("en");
 expect(data.error).toBe("Estimate not found."); expect(data.name).toBe("Смета не найдена.");
 expect(data.positions).toEqual([{name:"Воздуховод",unitPrice:123.45,total:246.9}]); expect(data.content).toBe("Данные клиента");
});
