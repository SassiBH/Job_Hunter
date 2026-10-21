import { ZodError } from "zod";
import { ClaudeError } from "@/lib/claude/client";
import { MissingKeyError } from "@/lib/env";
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

  if (error instanceof ZodError) {
    return body(400, { error: "Invalid data", code: "validation", details: error.issues });
  }
  if (error instanceof ResumeParseError) {
    return body(422, { error: error.message, code: "parse_failed" });
  }
  if (error instanceof MissingKeyError) {
    return body(400, { error: error.message, code: "missing_key", details: { key: error.key } });
  }
  if (error instanceof SearchSetupError || error instanceof ScoringSetupError) {
    return body(400, { error: error.message, code: "setup" });
  }
  if (error instanceof ClaudeError) {
    return body(error.status, { error: error.message, code: "claude" });
  }
  console.error(error);
  return body(500, { error: "Unexpected server error. See the server logs.", code: "internal" });
}
