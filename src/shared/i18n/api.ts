import { requestLocale } from "./config.ts";
import { translateText } from "./messages.ts";
type Handler = (request: Request, context: any) => Response | Promise<Response>;
/** Localize API-owned messages; customer names, item data and numeric values stay intact. */
export function withLocalizedResponse<T extends Handler>(handler: T): T {
  return (async (request: Request, context: any) => {
    const response = await handler(request, context);
    const locale = request ? requestLocale(request) : "ru";
    if (locale === "ru" || !response.headers.get("content-type")?.includes("application/json")) return response;
    const data = await response.clone().json();
    function visit(value: unknown, key = ""): unknown {
      if (typeof value === "string") return ["error", "hint", "message", "warning", "warnings", "details"].includes(key) ? translateText(value, locale) : value;
      if (Array.isArray(value)) return value.map(item => visit(item, key));
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,visit(v,k)]));
      return value;
    }
    const headers = new Headers(response.headers); headers.delete("content-length"); headers.set("Content-Language", locale);
    return new Response(JSON.stringify(visit(data)), { status: response.status, statusText: response.statusText, headers });
  }) as T;
}
