"use client";
import { useT } from "@shared/i18n/useT";


import { requestErrorMessage } from "@shared/lib/errors";
import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { cn } from "@shared/lib/cn";
import { downloadProposal } from "@shared/api/client";

interface DownloadProposalProps {
  sessionId: string;
  /** Сколько позиций получит цену — показываем в подсказке */
  pricedCount: number;
  className?: string;
  /** На телефоне в шапке оставляем только иконку. */
  compact?: boolean;
  report?: boolean;
}

/**
 * Кнопка «Скачать КП».
 *
 * Отдельная фича, а не часть таблицы: скачивание — действие пользователя
 * над всей сметой, а не над строкой.
 */
export function DownloadProposal({
  sessionId,
  pricedCount,
  className,
  compact = false,
  report = false,
}: DownloadProposalProps) {
  const $t = useT();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handle = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadProposal(sessionId, report);
    } catch (e) {
      setError(requestErrorMessage(e, report ? "Не удалось скачать отчёт. Попробуйте ещё раз." : "Не удалось скачать КП. Попробуйте ещё раз."));
    } finally {
      setBusy(false);
    }
  };

  const disabled = busy || (!report && pricedCount === 0);
  const label = report ? "Скачать отчёт" : "Скачать КП";

  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <button
        type="button"
        onClick={handle}
        disabled={disabled}
        className={cn("btn-primary text-sm", compact && "px-2.5 sm:px-5")}
        aria-label={$t(busy ? "Подготовка документа" : label)}
        title={
          $t(report ? "Полный отчёт о проверке сметы в DOCX" : pricedCount === 0
            ? "Для скачивания КП нужна хотя бы одна позиция с ценой"
            : `Скачать документ: ${pricedCount} позиций с ценой`)
        }
      >
        {$t(busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className={cn(compact && "hidden sm:inline")}>{$t("Подготовка…")}</span>
          </>
        ) : (
          <>
            <Download className="h-4 w-4" />
            <span className={cn(compact && "hidden sm:inline")}>{$t(label)}</span>
          </>
        ))}
      </button>

      {error && (
        <p className="max-w-xs text-xs text-bad" role="alert">
          {$t(error)}
        </p>
      )}
    </div>
  );
}
