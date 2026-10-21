import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { createElement as h } from "react";
import type { LetterHeader, LetterJson } from "@/lib/letters";
import { bodyParagraphs } from "@/lib/letters";

// Server-side PDF for left-to-right languages. react-pdf's bidi support is not
// reliable (mixed Arabic/Latin lines come out mis-ordered), so right-to-left
// letters use the browser's print-to-PDF view instead; see /letters/[id]/print.

export class RtlPdfUnsupportedError extends Error {
  constructor() {
    super("PDF export for right-to-left languages uses the print view: open it and choose “Save as PDF”.");
    this.name = "RtlPdfUnsupportedError";
  }
}

let fontsRegistered = false;

/** Register Noto Sans with react-pdf once (shared by letters and resumes). */
export function registerPdfFonts() {
  if (fontsRegistered) return;
  // Noto Sans covers Latin (incl. Central European), Greek and Cyrillic.
  const dir = path.join(process.cwd(), "node_modules", "@expo-google-fonts", "noto-sans");
  Font.register({
    family: "NotoSans",
    fonts: [
      { src: path.join(dir, "400Regular", "NotoSans_400Regular.ttf") },
      { src: path.join(dir, "700Bold", "NotoSans_700Bold.ttf"), fontWeight: 700 },
    ],
  });
  // Don't hyphenate words across lines.
  Font.registerHyphenationCallback((word) => [word]);
  fontsRegistered = true;
}

const styles = StyleSheet.create({
  page: { fontFamily: "NotoSans", fontSize: 11, lineHeight: 1.45, paddingVertical: 56, paddingHorizontal: 62, color: "#111" },
  name: { fontSize: 16, fontWeight: 700, marginBottom: 2 },
  small: { fontSize: 9.5, color: "#444" },
  recipient: { marginTop: 24 },
  date: { marginTop: 18, textAlign: "right" },
  subject: { marginTop: 18, fontWeight: 700 },
  paragraph: { marginTop: 10 },
});

export async function letterToPdf(letter: LetterJson, header: LetterHeader): Promise<Buffer> {
  if (letter.rtl) throw new RtlPdfUnsupportedError();
  registerPdfFonts();
  const doc = h(
    Document,
    { title: letter.subject, author: header.senderName, creator: "AI Job Hunter" },
    h(
      Page,
      { size: "A4", style: styles.page },
      h(View, null, h(Text, { style: styles.name }, header.senderName), ...header.senderLines.map((l, i) => h(Text, { key: i, style: styles.small }, l))),
      h(View, { style: styles.recipient }, ...header.recipientLines.map((l, i) => h(Text, { key: i }, l))),
      h(Text, { style: styles.date }, header.date),
      h(Text, { style: styles.subject }, letter.subject),
      ...bodyParagraphs(letter.body).map((p, i) => h(Text, { key: i, style: styles.paragraph }, p)),
    ),
  );
  return renderToBuffer(doc);
}
