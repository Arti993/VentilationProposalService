"use client";
import { positionReason } from "@shared/lib/position-reason";
import { useT } from "@shared/i18n/useT";


import { useMemo, useState } from "react";
import { ArrowDownUp, Download, Info, Search } from "lucide-react";
import { cn, formatMoney, formatNumber } from "@shared/lib/cn";
import { StatusBadge } from "@entities/estimate/ui/StatusBadge";
import { ReviewMatch } from "@features/review-match";
import type { EstimatePosition, PositionStatus } from "@entities/estimate/model/types";
import type { PriceItem } from "@features/upload-price/api/client";

interface EstimateTableProps {
  positions: EstimatePosition[];
  /** Клик по позиции — например, чтобы спросить агента про неё */
  onSelect?: (pos: EstimatePosition) => void;
  /**
   * Прайс организации. Нужен только для разбора спорных строк: чтобы
   * подсказать менеджеру, из чего выбирать. Если не передан, разбор не
   * показывается — таблица продолжает работать без него.
   */
  price?: PriceItem[];
  /** Смета, к которой относятся позиции: связывает разбор с КП */
  estimateId?: string;
}

type Filter = "all" | "priced" | "problems";

const FILTERS: Array<{ key: Filter; label: string; test: (s: PositionStatus) => boolean }> = [
  { key: "all", label: "Все", test: () => true },
  { key: "priced", label: "С ценой", test: (s) => s === "priced" },
  {
    key: "problems",
    label: "Требуют внимания",
    test: (s) => s !== "priced" && s !== "off_topic",
  },
];

/**
 * Таблица позиций сметы.
 *
 * Три вещи, которые нужны менеджеру сразу после загрузки и потому
 * вынесены наверх: фильтр по проблемным строкам, сортировка по сумме
 * (дорогое — первым) и поиск по названию. Всё остальное — украшение.
 *
 * ДВЕ ВЁРСТКИ, НЕ ОДНА
 *
 * До 640px — карточки, от 640px — таблица.
 *
 * Соблазн был оставить одну таблицу с горизонтальной прокруткой: кода
 * меньше, и на десктопе всё выглядит одинаково. На телефоне это работает
 * плохо: чтобы увидеть сумму — а менеджер смотрит в первую очередь на
 * неё, — нужно прокрутить таблицу вбок и потерять из виду название
 * позиции. Сравнивать строки при этом невозможно: цена одной и название
 * другой оказываются в кадре одновременно.
 *
 * Карточка держит название, количество, статус и сумму в одном блоке.
 * Данные те же, меняется только раскладка.
 */
export function EstimateTable({
  positions,
  onSelect,
  price,
  estimateId,
}: EstimateTableProps) {
  const $t = useT();

  const [filter, setFilter] = useState<Filter>("all");
  const [sortBySum, setSortBySum] = useState(false);
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter)!.test;
    const q = query.trim().toLowerCase();

    let list = positions.filter((p) => f(p.status));
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.matchedName ?? "").toLowerCase().includes(q),
      );
    }
    if (sortBySum) {
      list = [...list].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
    }
    return list;
  }, [positions, filter, sortBySum, query]);

  const exportCsv = () => {
    const header = ["№", "Позиция клиента", "Кол-во", "Ед.", "Статус", "Цена за ед.", "Сумма", "В прайсе"].map(label => $t(label));
    const rows = positions.map((p) => [
      p.posNo,
      p.name,
      p.qty,
      $t(p.unit ?? ""),
      p.status,
      p.unitPrice ?? "",
      p.total ?? "",
      p.matchedName ?? "",
    ]);

    // Точка с запятой и BOM: Excel в русской локали иначе не открывает
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join($t.locale === "en" ? "," : ";"))
        .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kp.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      {/* ── Панель управления ────────────────────────────── */}
      <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => {
            const count = positions.filter((p) => f.test(p.status)).length;
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all sm:px-3 sm:text-sm",
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {$t(f.label)}
                <span
                  className={cn(
                    "ml-1.5 rounded-md px-1.5 py-0.5 text-2xs tabular",
                    active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {$t(count)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-56 lg:flex-none">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={$t("Найти позицию")}
              className="field !py-1.5 !pl-8 !text-xs"
              aria-label={$t("Поиск по позициям")}
            />
          </div>

          <button
            type="button"
            onClick={() => setSortBySum((v) => !v)}
            className={cn(
              "btn-ghost !px-2.5 !py-1.5 !text-xs",
              sortBySum && "bg-slate-100 text-slate-900",
            )}
            aria-pressed={sortBySum}
          >
            <ArrowDownUp className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">{$t("По сумме")}</span>
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="btn-ghost !px-2.5 !py-1.5 !text-xs"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">CSV</span>
          </button>
        </div>
      </div>

      {/* ── Карточки: телефоны ───────────────────────────── */}
      <ul className="divide-y divide-slate-100 sm:hidden">
        {visible.map((p) => (
          <li key={p.posNo}>
            {/**
             * Кнопка выбора и блок разбора — СОСЕДИ, а не вложены друг в
             * друга. Вложенная кнопка недопустима в HTML (браузер
             * «расклеит» её), и клик по «подсказать позицию» заодно
             * спрашивал бы агента про эту же строку.
             */}
            <button
              type="button"
              onClick={() => onSelect?.(p)}
              className="w-full px-3 pb-1.5 pt-3 text-left transition-colors hover:bg-accent-50/40"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-slate-900">
                  <span className="mr-1.5 tabular text-slate-400">{$t(p.posNo)}.</span>
                  {p.name}
                </p>
                <StatusBadge status={p.status} withDot={false} />
              </div>

              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="text-2xs text-slate-500">
                  {$t(formatNumber(p.qty, $t.locale))}
                  {$t(p.unit ? ` ${p.unit}` : "")}
                  {$t(p.unitPrice != null && ` × ${formatMoney(p.unitPrice, $t.locale)}`)}
                </p>
                <p
                  className={cn(
                    "shrink-0 text-sm font-medium tabular",
                    p.total != null ? "text-slate-900" : "text-slate-400",
                  )}
                >
                  {$t(p.total != null ? formatMoney(p.total, $t.locale) : "без цены")}
                </p>
              </div>

              {p.matchedName && p.status === "priced" && (
                <p className="mt-1 truncate text-2xs text-slate-500">
                  {$t("в прайсе: ")}{p.matchedName}
                </p>
              )}
              {p.reason && (
                <p className="mt-1 text-2xs leading-relaxed text-slate-500">{$t(positionReason(p.reason))}</p>
              )}
            </button>

            {/* Разбор — только для строк без цены: именно там нужен человек */}
            {price && price.length > 0 && p.status !== "priced" && p.status !== "off_topic" && (
              <div className="px-3 pb-3">
                <ReviewMatch position={p} price={price} estimateId={estimateId} />
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* ── Таблица: от 640px ────────────────────────────── */}
      <div className="hidden w-full overflow-x-auto sm:block">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
              <th className="w-12 px-3 py-2.5 text-2xs font-semibold uppercase tracking-wider text-slate-500">
                №
              </th>
              <th className="px-3 py-2.5 text-2xs font-semibold uppercase tracking-wider text-slate-500">
                {$t("Позиция клиента")}</th>
              <th className="w-20 px-3 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-slate-500">
                {$t("Кол-во")}</th>
              <th className="w-20 px-3 py-2.5 text-2xs font-semibold uppercase tracking-wider text-slate-500">
                {$t("Статус")}</th>
              <th className="w-28 px-3 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-slate-500">
                {$t("Цена")}</th>
              <th className="w-32 px-3 py-2.5 text-right text-2xs font-semibold uppercase tracking-wider text-slate-500">
                {$t("Сумма")}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr
                key={p.posNo}
                onClick={() => onSelect?.(p)}
                className={cn(
                  "group border-b border-slate-100 transition-colors last:border-0",
                  onSelect && "cursor-pointer hover:bg-accent-50/40",
                )}
              >
                <td className="px-3 py-3 tabular text-xs text-slate-400">{$t(p.posNo)}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "text-slate-900 transition-colors",
                        onSelect && "group-hover:text-accent-700",
                      )}
                    >
                      {p.name}
                    </span>
                    {p.reason && (
                      <span title={$t(positionReason(p.reason))} className="text-slate-400">
                        <Info className="h-3.5 w-3.5" aria-hidden />
                      </span>
                    )}
                  </div>
                  {p.matchedName && p.status === "priced" && (
                    <p className="mt-0.5 truncate text-2xs text-slate-500">
                      {$t("в прайсе: ")}{p.matchedName}
                    </p>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular text-slate-700">
                  {$t(formatNumber(p.qty, $t.locale))}
                  {p.unit && <span className="ml-1 text-2xs text-slate-500">{$t(p.unit)}</span>}
                </td>
                <td className="px-3 py-3">
                  <StatusBadge status={p.status} withDot={false} />
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular text-slate-600">
                  {$t(formatMoney(p.unitPrice, $t.locale))}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular text-slate-900">
                  {$t(formatMoney(p.total, $t.locale))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {visible.length === 0 && (
        <div className="px-4 py-12 text-center sm:py-14">
          <p className="text-sm font-medium text-slate-700">{$t("Ничего не найдено")}</p>
          <p className="mt-1 text-xs text-slate-500">
            {$t(query ? `По запросу «${query}»` : "По выбранным условиям")} {$t(" позиций нет")}</p>
        </div>
      )}
    </div>
  );
}
