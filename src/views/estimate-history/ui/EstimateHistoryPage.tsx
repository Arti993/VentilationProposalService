
import { useT } from "@shared/i18n/useT";
import Link from "@shared/i18n/navigation";
import { History, Plus } from "lucide-react";
import { HeaderBar, HeaderBrand } from "@shared/ui/HeaderLayout";
import { UserMenu, type UserMenuProps } from "@widgets/user-menu";
import { EstimateHistoryList } from "./EstimateHistoryList";

export function EstimateHistoryPage({ user }: UserMenuProps) {
  const $t = useT();

 return <div className="min-h-screen bg-slate-50/70">
  <header className="border-b border-slate-200 bg-white/90"><HeaderBar><HeaderBrand /><UserMenu user={user} /></HeaderBar></header>
  <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
   <div className="flex flex-wrap items-center justify-between gap-4">
    <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-slate-900"><History className="h-5 w-5 text-accent-600" aria-hidden />{$t("История смет")}</h1>
    <Link prefetch={true} href="/app" className="btn-primary text-sm"><Plus className="h-4 w-4" aria-hidden />{$t("Новая смета")}</Link>
   </div>
   <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{$t("Сохранённые сметы, результаты расчёта и отчёты.")}</p>
   <EstimateHistoryList />
  </main>
 </div>;
}
