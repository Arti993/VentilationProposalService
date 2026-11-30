import { useT } from "@shared/i18n/useT";
import Link from "@shared/i18n/navigation";
import { ArrowRight, History, Languages } from "lucide-react";
import { HeaderBar, HeaderBrand } from "@shared/ui/HeaderLayout";
import { LanguageSwitcher } from "@shared/i18n/LanguageSwitcher";
import { UserMenu } from "@widgets/user-menu";
import { AccountSettings, PriceCard } from "@features/account-settings";

export interface AccountPageProps {
  user: { name: string; email: string; image: string | null };
  price: { hasOwnPrice: boolean; fileName: string | null; itemCount: number | null; uploadedAt: string | null; total: number };
}

export function AccountPage({ user, price }: AccountPageProps) {
  const $t = useT();
  return <div className="min-h-screen bg-slate-50/70">
    <header className="border-b border-slate-200 bg-white/90 backdrop-blur-xl">
      <HeaderBar><HeaderBrand /><UserMenu user={user} /></HeaderBar>
    </header>
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:py-12">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4 sm:mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{$t("Настройки аккаунта")}</h1>
        <Link href="/app" prefetch className="btn-secondary !px-4 !py-2.5 !text-sm">{$t("Перейти к расчёту")}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <AccountSettings initialName={user.name} initialImage={user.image} email={user.email} />
        <aside className="space-y-6">
          <section aria-labelledby="language-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2.5"><Languages className="h-4 w-4 text-slate-400" aria-hidden /><h2 id="language-heading" className="text-sm font-semibold text-slate-900">{$t("Язык интерфейса")}</h2></div>
            <LanguageSwitcher />
          </section>
          <Link href="/history" prefetch className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-accent-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 sm:p-6">
            <span className="rounded-lg bg-slate-50 p-2 text-slate-500"><History className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">{$t("История смет")}</span><span className="mt-1 block text-xs leading-relaxed text-slate-500">{$t("Сохранённые расчёты и отчёты")}</span></span>
            <ArrowRight className="mt-2 h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </aside>
        <div className="min-w-0 lg:col-span-2"><PriceCard {...price} /></div>
      </div>
    </main>
  </div>;
}
