import { ZodError } from "zod";
import { ApplicationNotFoundError, InvalidAttachmentError } from "@/lib/applications";
import { AuthError } from "@/lib/auth/accounts";
import { NoUserContextError } from "@/lib/auth/context";
import { ClaudeError } from "@/lib/claude/client";
import { MissingKeyError } from "@/lib/env";
import { LetterNotFoundError, LetterSetupError } from "@/lib/letters";
import { RtlPdfUnsupportedError } from "@/lib/letters/export/pdf";
import { ResumeNotFoundError, ResumeSetupError, UnresolvedFlagsError } from "@/lib/resume";
import { ResumeParseError } from "@/lib/parsing";
import { ScoringSetupError } from "@/lib/scoring";
import { SearchSetupError } from "@/lib/search/run";

export interface ApiErrorBody {
  error: string;
  code: string;
  details?: unknown;
}

/** Map known errors to a JSON response the UI can show as-is. */
export function errorResponse(error: unknown): Response {
  const body = (status: number, b: ApiErrorBody) => Response.json(b, { status });

  if (error instanceof AuthError) {
    return body(error.status, { error: error.message, code: "auth" });
  }
  if (error instanceof NoUserContextError) {
    return body(401, { error: "Please sign in.", code: "unauthorized" });
  }
  if (error instanceof ZodError) {
    return body(400, { error: "Invalid data", code: "validation", details: error.issues });
  }
  if (error instanceof ResumeParseError) {
    return body(422, { error: error.message, code: "parse_failed" });
  }
  if (error instanceof MissingKeyError) {
    return body(400, { error: error.message, code: "missing_key", details: { key: error.key } });
  }
  if (
    error instanceof SearchSetupError ||
    error instanceof ScoringSetupError ||
    error instanceof LetterSetupError ||
    error instanceof ResumeSetupError
  ) {
    return body(400, { error: error.message, code: "setup" });
  }
  if (error instanceof LetterNotFoundError || error instanceof ResumeNotFoundError || error instanceof ApplicationNotFoundError) {
    return body(404, { error: error.message, code: "not_found" });
  }
  if (error instanceof InvalidAttachmentError) {
    return body(400, { error: error.message, code: "invalid_attachment" });
  }
  if (error instanceof UnresolvedFlagsError) {
    return body(409, { error: error.message, code: "unresolved_flags" });
  }
  if (error instanceof RtlPdfUnsupportedError) {
    return body(400, { error: error.message, code: "use_print_view" });
  }
  if (error instanceof ClaudeError) {
    return body(error.status, { error: error.message, code: "claude" });
  }
  console.error(error);
  return body(500, { error: "Unexpected server error. See the server logs.", code: "internal" });
}
