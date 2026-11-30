import { asLocale, localizedPath } from "@shared/i18n/config";
import { makeTranslator } from "@shared/i18n/messages";
import { localizedMetadata } from "@shared/i18n/metadata";
import { setRequestLocale } from "next-intl/server";

import { useT } from "@shared/i18n/useT";
import { LandingPage } from "@views/landing";

/**
 * Главная страница.
 *
 * app-слой только связывает роут с view: никакой логики здесь нет.
 * Так роут остаётся тонким, а страницу можно переиспользовать в
 * другом окружении — например, в сторибуке или при A/B-тесте.
 */
export default async function Page(props: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await props.params).locale);
  setRequestLocale(locale);
  const $t = makeTranslator(locale);

  return <LandingPage />;
}
