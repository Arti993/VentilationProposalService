
import { useT } from "@shared/i18n/useT";
import { PageLoading } from "@shared/ui/PageLoading";
export default function Loading() {
  const $t = useT();
 return <PageLoading title={$t("Статистика сервиса")} />; }
