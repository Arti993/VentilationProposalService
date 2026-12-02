
import { useT } from "@shared/i18n/useT";
import Link from "@shared/i18n/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import type { EstimateSession } from "@entities/estimate/model/types";
import { HeaderBar, HeaderBrand } from "@shared/ui/HeaderLayout";
import { UserMenu, type UserMenuProps } from "@widgets/user-menu";
import { SummaryCards } from "@widgets/estimate-summary";
import { EstimateTable } from "@widgets/estimate-table";
import { DownloadProposal } from "@features/download-proposal";

export function SavedEstimatePage({ session, id, user }: { session: EstimateSession; id: string } & UserMenuProps) {
  const $t = useT();

 const date = new Intl.DateTimeFormat($t.locale, { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow" }).format(new Date(session.loadedAt));
 return <div className="min-h-screen bg-slate-50/70">
  <header className="border-b border-slate-200 bg-white/90"><HeaderBar><HeaderBrand /><UserMenu user={user} /></HeaderBar></header>
  <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
   <div>
    <Link prefetch={true} href="/history" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-accent-600"><ArrowLeft className="h-4 w-4" aria-hidden />{$t("История смет")}</Link>
    <h1 className="mt-4 break-words text-2xl font-semibold tracking-tight text-slate-900">{session.name}</h1>
    <p className="mt-2 text-sm text-slate-500">{$t("Проверена ")}{$t(date)} {$t(" (МСК)")}</p>
   </div>
   <div className="space-y-4">
    <SummaryCards stats={session.stats} />
    <div className="flex flex-wrap items-start gap-2">
     <DownloadProposal sessionId={id} pricedCount={session.stats.priced} report />
     {session.stats.priced > 0 && <DownloadProposal sessionId={id} pricedCount={session.stats.priced} />}
     <Link prefetch={true} href="/app" className="btn-secondary text-sm"><Plus className="h-4 w-4" aria-hidden />{$t("Новая смета")}</Link>
    </div>
   </div>
   <p className="text-sm text-slate-500">{$t("Расчёт сохранён с ценами, действовавшими на дату проверки.")}</p>
   <EstimateTable positions={session.positions} />
  </main>
 </div>;
}
