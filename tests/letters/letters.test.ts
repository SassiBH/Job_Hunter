import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";
import { loadPrompt } from "@/lib/claude/prompts";
import { findUnsupportedNumbers } from "@/lib/letters/check";
import { isRtl, letterDate } from "@/lib/letters/languages";

vi.mock("@/lib/db", () => ({ db: {} }));
const { bodyParagraphs, composeBody } = await import("@/lib/letters");
const { letterToDocx } = await import("@/lib/letters/export/docx");
const { letterToPdf, RtlPdfUnsupportedError } = await import("@/lib/letters/export/pdf");

const letter = (o: Record<string, unknown> = {}) => ({
  id: "l1",
  offerId: "o1",
  version: 1,
  tone: "formal" as const,
  language: "de",
  languageName: "German",
  rtl: false,
  subject: "Bewerbung als Frontend-Entwicklerin",
  body: "Sehr geehrte Damen und Herren,\n\nich bewerbe mich bei der Société Générale in Zürich.\n\nMit freundlichen Grüßen\nAda Łukasiewicz",
  warnings: [],
  edited: false,
  createdAt: "",
  updatedAt: "",
  ...o,
});

const header = {
  senderName: "Ada Łukasiewicz",
  senderLines: ["Tunis, Tunisia", "ada@example.test"],
  date: "21. Oktober 2026",
  recipientLines: ["Acme GmbH", "Berlin"],
};

describe("honesty check", () => {
  const profile = "Frontend Developer at Acme (2021 – Present). Reduced load time by 40%. Team of 6.";
  const posting = "We are 120 people. 30 days of vacation.";

  it("flags numbers that are in neither the profile nor the posting", () => {
    const warnings = findUnsupportedNumbers(
      "Since 2021 I reduced load time by 40% and led 12 engineers over 5 years. You are 120 people.",
      [profile, posting],
    );
    expect(warnings.map((w) => w.text)).toEqual(["12", "5"]);
    expect(warnings[0].message).toMatch(/led 12 engineers/);
  });

  it("treats Arabic-Indic digits like Western ones", () => {
    expect(findUnsupportedNumbers("خبرة ٤٠% في تحسين الأداء", [profile])).toEqual([]);
    expect(findUnsupportedNumbers("خبرة ٧ سنوات", [profile]).map((w) => w.text)).toEqual(["٧"]);
  });

  it("doesn't flag a number twice", () => {
    expect(findUnsupportedNumbers("3 teams, 3 products", [])).toHaveLength(1);
  });
});

describe("letter text", () => {
  it("composes greeting, paragraphs, closing and signature", () => {
    const body = composeBody(
      { language: "en", subject: "s", greeting: "Dear Hiring Team,", paragraphs: ["One.", " ", "Two."], closing: "Kind regards," },
      "Ada",
    );
    expect(body).toBe("Dear Hiring Team,\n\nOne.\n\nTwo.\n\nKind regards,\nAda");
    expect(bodyParagraphs(body)).toEqual(["Dear Hiring Team,", "One.", "Two.", "Kind regards,\nAda"]);
  });

  it("knows right-to-left languages and formats dates per language", () => {
    expect(isRtl("ar")).toBe(true);
    expect(isRtl("de")).toBe(false);
    expect(letterDate("de", new Date("2026-10-21T12:00:00Z"))).toBe("21. Oktober 2026");
    expect(letterDate("fr", new Date("2026-10-21T12:00:00Z"))).toBe("21 octobre 2026");
  });

  it("asks for the posting's language in auto mode", async () => {
    const { user } = await loadPrompt("cover-letter", {
      profile: "P",
      title: "T",
      company: "C",
      location: "L",
      description: "D",
      tone: "modern",
      language_instruction: "write in the language the job posting is written in.",
    });
    expect(user).toContain("Write a modern cover letter for this job. Language: write in the language the job posting is written in.");
  });
});

describe("exports", () => {
  it("writes a DOCX with header, subject and every paragraph", async () => {
    const buffer = await letterToDocx(letter(), header);
    const { value } = await mammoth.extractRawText({ buffer });
    for (const text of ["Ada Łukasiewicz", "Acme GmbH", "21. Oktober 2026", "Bewerbung als Frontend-Entwicklerin", "Société Générale in Zürich", "Mit freundlichen Grüßen"]) {
      expect(value).toContain(text);
    }
  });

  it("marks right-to-left DOCX paragraphs as bidirectional", async () => {
    const buffer = await letterToDocx(letter({ language: "ar", rtl: true, body: "السيد المدير،\n\nنص الرسالة." }), header);
    const { value } = await mammoth.extractRawText({ buffer });
    expect(value).toContain("نص الرسالة.");
    // The XML inside the DOCX carries <w:bidi/> on the paragraphs.
    const { default: JSZip } = await import("jszip");
    const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml")!.async("string");
    expect(xml).toContain("<w:bidi/>");
  });

  it("writes a PDF with extended Latin characters intact", async () => {
    const buffer = await letterToPdf(letter(), header);
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(buffer)), { mergePages: true });
    expect(text).toContain("Ada Łukasiewicz");
    expect(text).toContain("Société Générale in Zürich");
    expect(text).toContain("Mit freundlichen Grüßen");
  }, 30000);

  it("refuses server PDFs for right-to-left letters (print view instead)", async () => {
    await expect(letterToPdf(letter({ rtl: true, language: "ar" }), header)).rejects.toBeInstanceOf(RtlPdfUnsupportedError);
  });
});
