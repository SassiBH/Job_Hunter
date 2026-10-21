import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { createElement as h } from "react";
import { isRtl } from "@/lib/letters/languages";
import { registerPdfFonts, RtlPdfUnsupportedError } from "@/lib/letters/export/pdf";
import { sectionTitles, type ResolvedResume } from "../resolve";

// ATS-friendly PDF: one column, selectable text, standard headings.
// Right-to-left resumes use the browser print view (see letters/export/pdf.ts).

const styles = StyleSheet.create({
  page: { fontFamily: "NotoSans", fontSize: 10, lineHeight: 1.4, paddingVertical: 40, paddingHorizontal: 48, color: "#111" },
  name: { fontSize: 18, fontWeight: 700 },
  headline: { fontSize: 12, marginTop: 2 },
  contact: { fontSize: 9, color: "#444", marginTop: 4 },
  heading: { fontSize: 11, fontWeight: 700, marginTop: 14, marginBottom: 5, paddingBottom: 2, borderBottomWidth: 0.75, borderBottomColor: "#999", textTransform: "uppercase" },
  strong: { fontWeight: 700 },
  meta: { fontSize: 9, color: "#444", marginBottom: 3 },
  entry: { marginTop: 7 },
  bullet: { flexDirection: "row", marginTop: 2 },
  bulletDot: { width: 10 },
  bulletText: { flex: 1 },
});

export async function resumeToPdf(r: ResolvedResume): Promise<Buffer> {
  if (isRtl(r.language)) throw new RtlPdfUnsupportedError();
  registerPdfFonts();
  const t = sectionTitles(r.language);
  const bullet = (text: string, key: number) =>
    h(View, { key, style: styles.bullet, wrap: false }, h(Text, { style: styles.bulletDot }, "•"), h(Text, { style: styles.bulletText }, text));

  const sections = [];
  if (r.summary) sections.push(h(Text, { key: "sh", style: styles.heading }, t.summary), h(Text, { key: "s" }, r.summary));
  if (r.skills.length) sections.push(h(Text, { key: "kh", style: styles.heading }, t.skills), h(Text, { key: "k" }, r.skills.join(", ")));
  if (r.experience.length) {
    sections.push(h(Text, { key: "eh", style: styles.heading }, t.experience));
    r.experience.forEach((e, i) =>
      sections.push(
        h(
          View,
          { key: `e${i}`, style: styles.entry },
          h(Text, { style: styles.strong }, `${e.role} — ${e.company}`),
          h(Text, { style: styles.meta }, [e.location, e.dates].filter(Boolean).join("  |  ")),
          ...e.bullets.map(bullet),
        ),
      ),
    );
  }
  if (r.projects.length) {
    sections.push(h(Text, { key: "ph", style: styles.heading }, t.projects));
    r.projects.forEach((p, i) =>
      sections.push(
        h(
          View,
          { key: `p${i}`, style: styles.entry, wrap: false },
          h(Text, { style: styles.strong }, p.link ? `${p.name}  (${p.link})` : p.name),
          p.description ? h(Text, null, p.description) : null,
          p.technologies.length ? h(Text, { style: styles.meta }, p.technologies.join(", ")) : null,
        ),
      ),
    );
  }
  if (r.education.length) {
    sections.push(h(Text, { key: "dh", style: styles.heading }, t.education));
    r.education.forEach((e, i) =>
      sections.push(
        h(
          View,
          { key: `d${i}`, style: styles.entry, wrap: false },
          h(Text, { style: styles.strong }, e.degree),
          h(Text, { style: styles.meta }, [e.institution, e.location, e.dates].filter(Boolean).join("  |  ")),
          e.details ? h(Text, null, e.details) : null,
        ),
      ),
    );
  }
  if (r.certifications.length) {
    sections.push(h(Text, { key: "ch", style: styles.heading }, t.certifications));
    r.certifications.forEach((c, i) => sections.push(bullet([c.name, c.issuer, c.date].filter(Boolean).join(" — "), 1000 + i)));
  }
  if (r.languages.length) {
    sections.push(h(Text, { key: "lh", style: styles.heading }, t.languages), h(Text, { key: "l" }, r.languages.map((l) => `${l.language} (${l.level})`).join(", ")));
  }

  const doc = h(
    Document,
    { title: `${r.name} — ${r.headline}`, author: r.name, creator: "AI Job Hunter" },
    h(
      Page,
      { size: "A4", style: styles.page },
      h(Text, { style: styles.name }, r.name),
      h(Text, { style: styles.headline }, r.headline),
      h(Text, { style: styles.contact }, r.contact.join("  |  ")),
      ...sections,
    ),
  );
  return renderToBuffer(doc);
}
