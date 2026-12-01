import { randomUUID } from "node:crypto";
import { loadPrice } from "@/db/repositories/price";
import { getSession, saveSession } from "@/db/repositories/sessions";
import { getJob } from "@/db/repositories/estimateJobs";
import { queueEstimate, reconcileJob, publicJob } from "@/lib/estimate/queue";
import { parseEstimateText } from "@/lib/estimate/parse";
import { prepareEstimateRows } from "@/lib/estimate/prepare";
import { processRows } from "@/lib/matcher/hybrid";
import { createSession } from "@/lib/agent/session";
import { isDemoOrg } from "@/lib/auth/org";
import { consume } from "@/lib/limits/usage";
import { documentUrl } from "./download";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
const result = (data: Record<string, unknown>): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(data) }],
  structuredContent: data,
});
const failure = (text: string): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text }],
});
export async function createProposal(
  orgId: string,
  args: {
    text: string;
    name: string;
    request_id?: string;
    locale: "ru" | "en";
  },
): Promise<CallToolResult> {
  try {
    const rows = parseEstimateText(args.text);
    if (!rows.length || rows.length > 5000)
      return failure("Передайте от 1 до 5000 строк сметы с количеством.");
    if (
      rows.some(
        (row) =>
          !Number.isFinite(row.qty) ||
          row.qty <= 0 ||
          row.qty > 1e9 ||
          row.name.length > 1000,
      )
    )
      return failure("Проверьте наименования и количество в строках сметы.");
    if (isDemoOrg(orgId) && rows.length > 20)
      return failure(
        "В демо можно создать КП до 20 позиций. Для больших смет подключите токен своей организации.",
      );
    const limit = await consume({
      action: "upload",
      scope: "org",
      key: "mcp:create:" + orgId,
    });
    if (limit.remaining < 0) return failure("Создание КП временно недоступно.");
    if (!limit.allowed)
      return failure("Достигнут лимит создания КП. Попробуйте позже.");
    if (!isDemoOrg(orgId)) {
      const job = await queueEstimate(
        args.name,
        rows,
        { orgId, userId: null },
        args.request_id ?? randomUUID(),
        args.locale,
      );
      return result({
        proposalId: job.id,
        ...job,
        nextTool: "get_proposal_status",
      });
    }
    // Demo calculations are bounded and deterministic; no paid resolver is invoked.
    const started = Date.now(),
      price = await loadPrice(orgId);
    const prepared = await prepareEstimateRows(rows, price, orgId);
    const session = createSession(
      args.name,
      await processRows(prepared, price, {
        useLlm: false,
        locale: args.locale,
      }),
    );
    const id = randomUUID();
    await saveSession(
      id,
      session,
      { orgId, userId: null },
      Date.now() - started,
    );
    return result({
      proposalId: id,
      status: "succeeded",
      stats: session.stats,
      nextTool: "export_docx",
    });
  } catch (e) {
    return failure(
      (e as { code?: string }).code === "P0001"
        ? "Уже обрабатываются две сметы. Дождитесь завершения одной из них."
        : "Не удалось создать КП. Попробуйте ещё раз.",
    );
  }
}
export async function proposalStatus(
  orgId: string,
  id: string,
): Promise<CallToolResult> {
  try {
    const session = await getSession(id, orgId);
    if (session)
      return result({
        proposalId: id,
        status: "succeeded",
        name: session.name,
        stats: session.stats,
        nextTool: "export_docx",
      });
    const job = await getJob(id, orgId, false);
    if (!job) return failure("Смета не найдена в этой организации.");
    return result({ proposalId: id, ...publicJob(await reconcileJob(job)) });
  } catch {
    return failure(
      "Не удалось получить состояние расчёта. Попробуйте ещё раз.",
    );
  }
}
export async function exportProposal(
  orgId: string,
  id: string,
  locale: "ru" | "en",
): Promise<CallToolResult> {
  try {
    const session = await getSession(id, orgId);
    if (!session)
      return failure(
        "Готовое КП не найдено в этой организации. Проверьте состояние расчёта.",
      );
    if (!session.positions.some((p) => p.status === "priced"))
      return failure("Для формирования КП нужна хотя бы одна позиция с ценой.");
    const url = documentUrl(id, orgId, locale);
    return {
      content: [
        {
          type: "text",
          text:
            "Ссылка на DOCX действует 5 минут. Она открывает доступ только к этому документу: " +
            url,
        },
        {
          type: "resource_link",
          name: "proposal.docx",
          title: "Скачать КП",
          uri: url,
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
      ],
      structuredContent: { proposalId: id, url, expiresInSeconds: 300 },
    };
  } catch {
    return failure("Не удалось подготовить скачивание КП. Попробуйте ещё раз.");
  }
}
