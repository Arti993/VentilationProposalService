export const locales = ["ru", "en"] as const;
export type Locale = typeof locales[number];
export const LOCALE_COOKIE = "kp_locale";
export const RUSSIAN_COUNTRIES = new Set(["RU", "BY", "KZ", "KG"]);
export const isLocale = (value: unknown): value is Locale => value === "ru" || value === "en";
export const asLocale = (value: unknown): Locale => isLocale(value) ? value : "ru";
export function detectLocale(country: string | null, preference?: string | null, acceptLanguage = ""): Locale {
  if (isLocale(preference)) return preference;
  if (country && /^[A-Z]{2}$/i.test(country)) return RUSSIAN_COUNTRIES.has(country.toUpperCase()) ? "ru" : "en";
  const languages = acceptLanguage.split(",").map((part,index) => {
    const [tag, quality] = part.trim().split(";q=");
    return { tag: tag?.split("-")[0].toLowerCase(), q: quality === undefined ? 1 : Number(quality), index };
  }).filter(item => isLocale(item.tag) && item.q > 0).sort((a,b) => b.q-a.q || a.index-b.index);
  return asLocale(languages[0]?.tag);
}
export function localizedPath(href: string, locale: Locale): string {
  if (!href.startsWith("/") || href.startsWith("//") || /^\/(api|_next|_vercel|\.well-known)(?:[/?#]|$)/.test(href)) return href;
  const withoutLocale = href.replace(/^\/(ru|en)(?=[/?#]|$)/, "");
  return `/${locale}${withoutLocale === "/" ? "" : withoutLocale}`;
}
export function requestLocale(request: Request): Locale {
  const explicit = request.headers.get("x-app-locale");
  if (isLocale(explicit)) return explicit;
  const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(LOCALE_COOKIE+"="))?.split("=")[1];
  return detectLocale(request.headers.get("x-vercel-ip-country"), cookie, request.headers.get("accept-language") ?? "");
}
