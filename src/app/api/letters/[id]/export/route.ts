import { withUser } from "@/lib/auth/route";
import { connection, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api";
import { getLetterForExport } from "@/lib/letters";
import { letterToDocx } from "@/lib/letters/export/docx";
import { letterToPdf } from "@/lib/letters/export/pdf";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
} as const;

/** File name like "Cover letter - Acme - Frontend Developer.pdf", safe for every OS. */
function fileName(company: string, title: string, ext: string): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return `Cover letter - ${clean(company)} - ${clean(title)}.${ext}`;
}

async function handleGET(request: NextRequest, ctx: RouteContext<"/api/letters/[id]/export">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    const format = request.nextUrl.searchParams.get("format") === "pdf" ? "pdf" : "docx";
    const { letter, header, offer } = await getLetterForExport(id);
    const buffer = format === "pdf" ? await letterToPdf(letter, header) : await letterToDocx(letter, header);
    const name = fileName(offer.company, offer.title, format);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": TYPES[format],
        // ASCII fallback plus the UTF-8 name for browsers that support it.
        "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

// Every route requires a signed-in user; see lib/auth/route.ts.
export const GET = withUser(handleGET);
