import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import type { LetterHeader, LetterJson } from "@/lib/letters";
import { bodyParagraphs } from "@/lib/letters";

// Word handles right-to-left text natively once paragraphs are marked bidirectional.

const FONT_LTR = "Calibri";
const FONT_RTL = "Arial";

export async function letterToDocx(letter: LetterJson, header: LetterHeader): Promise<Buffer> {
  const rtl = letter.rtl;
  const font = rtl ? FONT_RTL : FONT_LTR;
  const run = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
    new TextRun({ text, font, size: opts.size ?? 22, bold: opts.bold, rightToLeft: rtl });
  const para = (children: TextRun[], opts: { after?: number; alignment?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
    new Paragraph({ children, bidirectional: rtl, spacing: { after: opts.after ?? 0 }, alignment: opts.alignment });

  // Lines within a paragraph (e.g. "Kind regards,\nName") become line breaks.
  const multiline = (text: string) =>
    text.split("\n").map((line, i) => new TextRun({ text: line, font, size: 22, rightToLeft: rtl, break: i > 0 ? 1 : 0 }));

  const children: Paragraph[] = [
    para([run(header.senderName, { bold: true, size: 28 })], { after: 40 }),
    ...header.senderLines.map((line) => para([run(line, { size: 20 })])),
    para([], { after: 240 }),
    ...header.recipientLines.map((line) => para([run(line)])),
    para([run(header.date)], { after: 240, alignment: rtl ? AlignmentType.LEFT : AlignmentType.RIGHT }),
    para([run(letter.subject, { bold: true })], { after: 240 }),
    ...bodyParagraphs(letter.body).map((p) => para(multiline(p), { after: 200 })),
  ];

  const doc = new Document({
    creator: header.senderName || "AI Job Hunter",
    title: letter.subject,
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 } } }, children }],
  });
  return Packer.toBuffer(doc);
}
