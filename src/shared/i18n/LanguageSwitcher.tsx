"use client";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { asLocale, LOCALE_COOKIE, localizedPath, type Locale } from "./config";
export function LanguageSwitcher() {
  const locale = asLocale(useLocale()); const pathname = usePathname(); const router = useRouter();
  function change(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    router.replace(localizedPath(pathname, next) + location.search + location.hash);
  }
  return <nav aria-label={locale === "en" ? "Language" : "Язык"} className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
    {(["ru", "en"] as const).map(item => <button key={item} type="button" onClick={() => change(item)} aria-pressed={locale === item}
      lang={item} aria-label={item === "en" ? "English" : "Русский"}
      className={`rounded-md px-2 py-1.5 transition-colors ${locale === item ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100"}`}>{item.toUpperCase()}</button>)}
  </nav>;
}
