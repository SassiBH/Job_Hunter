import { withUser } from "@/lib/auth/route";
import { connection, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api";
import { getResumeForExport } from "@/lib/resume";
import { resumeToDocx } from "@/lib/resume/export/docx";
import { resumeToPdf } from "@/lib/resume/export/pdf";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
} as const;

function fileName(person: string, company: string, ext: string): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return `${clean(person) || "Resume"} - Resume - ${clean(company)}.${ext}`;
}

/** Export a version; refused (409) while honesty flags are unresolved. */
async function handleGET(request: NextRequest, ctx: RouteContext<"/api/resumes/[id]/export">) {
  // Reads the database: must run per request, never be prerendered at build time.
  await connection();
  try {
    const { id } = await ctx.params;
    const format = request.nextUrl.searchParams.get("format") === "pdf" ? "pdf" : "docx";
    const { resolved, offer } = await getResumeForExport(id);
    const buffer = format === "pdf" ? await resumeToPdf(resolved) : await resumeToDocx(resolved);
    const name = fileName(resolved.name, offer.company, format);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": TYPES[format],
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
