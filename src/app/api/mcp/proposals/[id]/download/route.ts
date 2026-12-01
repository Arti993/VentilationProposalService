import { getSession } from "@/db/repositories/sessions";
import { readDocumentToken } from "@/lib/mcp/download";
import { buildProposalDocx, proposalFileName } from "@/lib/proposal/docx";
export const runtime = "nodejs";
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
  };
  const reject = () =>
    Response.json(
      {
        ok: false,
        error:
          "Ссылка недействительна или срок её действия истёк. Запросите скачивание заново.",
      },
      { status: 404, headers },
    );
  const token = readDocumentToken(
    new URL(req.url).searchParams.get("token") ?? "",
    id,
  );
  if (!token) return reject();
  try {
    const session = await getSession(id, token.org);
    if (!session) return reject();
    if (!session.positions.some((p) => p.status === "priced"))
      return Response.json(
        { ok: false, error: "В КП нет позиций с ценой." },
        { status: 422, headers },
      );
    const buffer = await buildProposalDocx({ session, locale: token.locale });
    return new Response(new Uint8Array(buffer), {
      headers: {
        ...headers,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="proposal.docx"; filename*=UTF-8''${encodeURIComponent(proposalFileName(undefined, token.locale))}`,
      },
    });
  } catch {
    return Response.json(
      { ok: false, error: "Не удалось сформировать КП." },
      { status: 503, headers },
    );
  }
}
