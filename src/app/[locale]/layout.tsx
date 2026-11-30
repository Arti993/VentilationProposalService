import type { Metadata, Viewport } from "next";
import "../globals.css";
import { NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale, locales, type Locale } from "@shared/i18n/config";
import { makeTranslator } from "@shared/i18n/messages";

/**
 * Корневой layout.
 *
 * Название бренда — «Вентиляционное оборудование. Расчёт стоимости».
 * Это не слоган, а описание: человек, который получил ссылку от коллеги,
 * должен понять по заголовку вкладки, что за сервис, не открывая его.
 *
 * Иконки лежат файлами в этой же папке (icon.svg, apple-icon.svg):
 * Next сам добавляет теги <link> в нужном порядке и формате. Прописывать
 * их в metadata вручную не нужно и даже вредно — получится два
 * конкурирующих набора, и браузер выберет не тот.
 */
const baseMetadata: Metadata = {
  // metadataBase нужен для абсолютных URL в openGraph: без него
  // соцсети не смогут показать превью, потому что относительные пути
  // они не разрешают
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://ventilation-proposal-service.vercel.app",
  ),
  title: {
    default: "Вентиляционное оборудование. Расчёт стоимости",
    // Подстраницы: сначала их название, потом бренд через точку,
    // как принято в русскоязычных каталогах
    template: "%s — Вентиляционное оборудование",
  },
  description:
    "Коммерческое предложение по смете клиента: каждая позиция сопоставляется с прайсом, цена ставится только при однозначном совпадении.",
  applicationName: "Вентиляционное оборудование",
  openGraph: {
    title: "Вентиляционное оборудование. Расчёт стоимости",
    description:
      "Смета клиента превращается в коммерческое предложение. Цены — только из прайса.",
    type: "website",
    locale: "ru_RU",
  },
  // Без явного robots Next отдаёт index,follow — оставляем как есть,
  // но фиксируем намеренно, чтобы это не было случайностью
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  // Цвет адресной строки на мобильном совпадает с фоном шапки:
  // строка сливается с сайтом, а не висит серой полосой
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  // Не блокируем масштабирование: людям со слабым зрением нужно
  // разглядывать таблицу с ценами
  maximumScale: 5,
};

export function generateStaticParams() { return locales.map(locale => ({ locale })); }
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: value } = await params; const locale: Locale = isLocale(value) ? value : "ru";
  const t = makeTranslator(locale);
  return { ...baseMetadata, title: { default: t("Вентиляционное оборудование. Расчёт стоимости"), template: t("%s — Вентиляционное оборудование") },
    description: t(String(baseMetadata.description)), applicationName: t("Вентиляционное оборудование"),
    openGraph: { title: t("Вентиляционное оборудование. Расчёт стоимости"), description: t("Смета клиента превращается в коммерческое предложение. Цены — только из прайса."), type: "website", locale: locale === "en" ? "en_US" : "ru_RU" },
    alternates: { languages: { ru: "/ru", en: "/en" } },
  };
}
export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <html lang={locale}><body className="min-h-screen bg-white antialiased">
    <NextIntlClientProvider locale={locale} messages={{}} timeZone="UTC">{children}</NextIntlClientProvider>
  </body></html>;
}
