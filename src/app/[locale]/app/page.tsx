import { asLocale, localizedPath } from "@shared/i18n/config";
import { makeTranslator } from "@shared/i18n/messages";
import { localizedMetadata } from "@shared/i18n/metadata";
import { setRequestLocale } from "next-intl/server";

import { useT } from "@shared/i18n/useT";
import { ProposalPage } from "@views/proposal";

const pageMetadata = {
  title: "Приложение — КП по смете",
  description: "Загрузите смету клиента и получите коммерческое предложение.",
};
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return localizedMetadata(pageMetadata, asLocale((await params).locale));
}

// Форма не содержит приватных данных и доступна сразу из статической страницы.
// Сессию для меню читает UserMenu; API отдельно проверяют доступ к данным.
export default async function AppPage(props: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await props.params).locale);
  setRequestLocale(locale);
  const $t = makeTranslator(locale);

  return <ProposalPage />;
}
