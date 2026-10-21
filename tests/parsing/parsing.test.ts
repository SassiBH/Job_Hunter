import { describe, expect, it } from "vitest";
import { detectKind, extractResumeText, normalizeText, ResumeParseError } from "@/lib/parsing";

describe("detectKind", () => {
  it("detects by MIME type or extension", () => {
    expect(detectKind("cv.PDF", "")).toBe("pdf");
    expect(detectKind("cv", "application/pdf")).toBe("pdf");
    expect(detectKind("cv.docx", "application/octet-stream")).toBe("docx");
  });

  it("explains that legacy .doc is unsupported", () => {
    expect(() => detectKind("cv.doc", "application/msword")).toThrow(/\.docx/);
  });

  it("rejects other types", () => {
    expect(() => detectKind("cv.txt", "text/plain")).toThrow(ResumeParseError);
  });
});

describe("normalizeText", () => {
  it("collapses whitespace and blank lines", () => {
    expect(normalizeText("a   b\r\n\r\n\r\n\r\n  c d  ")).toBe("a b\n\nc d");
  });
});

describe("extractResumeText", () => {
  it("rejects empty files", async () => {
    await expect(extractResumeText(new Uint8Array(), "cv.pdf", "application/pdf")).rejects.toThrow(/empty/);
  });

  it("reports unreadable PDFs as parse errors", async () => {
    const junk = new TextEncoder().encode("not really a pdf");
    await expect(extractResumeText(junk, "cv.pdf", "application/pdf")).rejects.toBeInstanceOf(ResumeParseError);
  });

  it("reports unreadable DOCX as parse errors", async () => {
    const junk = new TextEncoder().encode("not a zip");
    await expect(extractResumeText(junk, "cv.docx", "")).rejects.toBeInstanceOf(ResumeParseError);
  });
});
