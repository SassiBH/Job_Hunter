import { z } from "zod";
import { callStructured } from "@/lib/claude/client";
import type { Evidence, TriState } from "./types";

export const VisaAiSchema = z.object({
  visaSponsorship: z.enum(["yes", "no", "unknown"]),
  quote: z.string().describe("The deciding sentence, copied exactly from the excerpts; empty if none"),
  explanation: z.string(),
});

export interface VisaAiResult {
  /** Hash of the offer content the answer is for; a changed listing is asked again. */
  hash: string;
  label: TriState;
  quote: string;
  quoteFound: boolean;
  explanation: string;
}

const MAX_EXCERPT_CHARS = 2500;

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Claude must quote the listing; check the quote really is in it. */
export function quoteIsInText(quote: string, text: string): boolean {
  const q = squash(quote).replace(/[…]+$/, "");
  return q.length > 0 && squash(text).includes(q);
}

export async function classifyVisaWithClaude(
  offer: { title: string; location: string; description: string },
  mentions: string[],
  hash: string,
): Promise<VisaAiResult> {
  let excerpts = "";
  for (const sentence of mentions) {
    if (excerpts.length + sentence.length > MAX_EXCERPT_CHARS) break;
    excerpts += `- ${sentence}\n`;
  }
  const answer = await callStructured({
    feature: "classify-visa",
    prompt: "classify-visa",
    vars: { title: offer.title, location: offer.location, excerpts: excerpts.trim() },
    schema: VisaAiSchema,
    effort: "low",
    maxTokens: 4000,
  });
  return {
    hash,
    label: answer.visaSponsorship,
    quote: answer.quote.trim(),
    quoteFound: quoteIsInText(answer.quote, offer.description),
    explanation: answer.explanation.trim(),
  };
}

export function visaAiEvidence(result: VisaAiResult): Evidence {
  const text = result.quote
    ? result.quoteFound
      ? result.quote
      : `${result.quote} (quote not found verbatim in the listing; verify manually)`
    : result.explanation;
  return {
    field: "visa",
    label: result.label,
    method: "claude",
    text: result.quote && result.explanation ? `${text} — ${result.explanation}` : text,
    confidence: result.label === "unknown" ? "low" : result.quoteFound ? "medium" : "low",
  };
}
