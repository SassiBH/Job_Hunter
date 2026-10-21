import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export class ResumeParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeParseError";
  }
}

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;

const PDF_TYPES = ["application/pdf"];
const DOCX_TYPES = [
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export type ResumeKind = "pdf" | "docx";

export function detectKind(fileName: string, mimeType: string): ResumeKind {
  const lower = fileName.toLowerCase();
  if (PDF_TYPES.includes(mimeType) || lower.endsWith(".pdf")) return "pdf";
  if (DOCX_TYPES.includes(mimeType) || lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".doc")) {
    throw new ResumeParseError(
      "Old .doc files are not supported. Save the resume as .docx or PDF and upload again.",
    );
  }
  throw new ResumeParseError("Unsupported file type. Upload a PDF or DOCX resume.");
}

async function parsePdf(buffer: Uint8Array): Promise<string> {
  let pdf;
  try {
    pdf = await getDocumentProxy(buffer);
  } catch {
    throw new ResumeParseError("The PDF could not be opened. It may be corrupted or password-protected.");
  }
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

async function parseDocx(buffer: Uint8Array): Promise<string> {
  try {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
    return value;
  } catch {
    throw new ResumeParseError("The DOCX file could not be read. Re-save it in Word and try again.");
  }
}

/** Collapse runs of spaces and blank lines left by PDF/DOCX extraction. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractResumeText(
  buffer: Uint8Array,
  fileName: string,
  mimeType: string,
): Promise<string> {
  if (buffer.byteLength === 0) throw new ResumeParseError("The uploaded file is empty.");
  if (buffer.byteLength > MAX_RESUME_BYTES) {
    throw new ResumeParseError("The file is larger than 10 MB.");
  }
  const kind = detectKind(fileName, mimeType);
  const text = normalizeText(kind === "pdf" ? await parsePdf(buffer) : await parseDocx(buffer));
  if (text.length < 50) {
    throw new ResumeParseError(
      kind === "pdf"
        ? "No text found in the PDF. It is probably a scanned image; export a text-based PDF or upload the DOCX."
        : "The document contains almost no text.",
    );
  }
  return text;
}
