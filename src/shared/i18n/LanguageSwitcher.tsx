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
  return <fieldset className="space-y-2">
    <legend className="sr-only">{locale === "en" ? "Interface language" : "Язык интерфейса"}</legend>
    {(["ru", "en"] as const).map(item => <label key={item} className="relative flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 transition-colors has-[:checked]:border-accent-500 has-[:checked]:bg-accent-50/50 hover:bg-slate-50">
      <input type="radio" name="interface-language" value={item} checked={locale === item} onChange={() => change(item)} className="h-4 w-4 accent-accent-600" />
      <span lang={item} className="flex-1 text-sm font-medium text-slate-900">{item === "ru" ? "Русский" : "English"}</span>
      <span className="text-xs font-medium text-slate-400" aria-hidden>{item.toUpperCase()}</span>
    </label>)}
  </fieldset>;
}
