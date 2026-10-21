import { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } from "docx";
import { isRtl } from "@/lib/letters/languages";
import { sectionTitles, type ResolvedResume } from "../resolve";

// ATS-friendly Word resume: one column, real headings, real bullet lists,
// no tables, text boxes, images, headers or footers.

export async function resumeToDocx(r: ResolvedResume): Promise<Buffer> {
  const rtl = isRtl(r.language);
  const font = rtl ? "Arial" : "Calibri";
  const t = sectionTitles(r.language);
  const run = (text: string, o: { bold?: boolean; size?: number; italics?: boolean; color?: string } = {}) =>
    new TextRun({ text, font, size: o.size ?? 21, bold: o.bold, italics: o.italics, color: o.color, rightToLeft: rtl });
  const p = (children: TextRun[], o: { after?: number; before?: number; bullet?: boolean; center?: boolean } = {}) =>
    new Paragraph({
      children,
      bidirectional: rtl,
      bullet: o.bullet ? { level: 0 } : undefined,
      spacing: { before: o.before ?? 0, after: o.after ?? 40 },
      alignment: o.center ? AlignmentType.CENTER : undefined,
    });
  const heading = (text: string) =>
    new Paragraph({
      children: [run(text.toUpperCase(), { bold: true, size: 23 })],
      bidirectional: rtl,
      spacing: { before: 240, after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 2 } },
    });

  const children: Paragraph[] = [
    p([run(r.name, { bold: true, size: 34 })], { after: 20 }),
    p([run(r.headline, { size: 24 })], { after: 40 }),
    p([run(r.contact.join("  |  "), { size: 19, color: "444444" })], { after: 120 }),
  ];

  if (r.summary) children.push(heading(t.summary), p([run(r.summary)], { after: 80 }));
  if (r.skills.length) children.push(heading(t.skills), p([run(r.skills.join(", "))], { after: 80 }));

  if (r.experience.length) {
    children.push(heading(t.experience));
    for (const e of r.experience) {
      children.push(p([run(`${e.role} — ${e.company}`, { bold: true })], { before: 120, after: 20 }));
      children.push(p([run([e.location, e.dates].filter(Boolean).join("  |  "), { italics: true, size: 19, color: "444444" })], { after: 60 }));
      for (const b of e.bullets) children.push(p([run(b)], { bullet: true, after: 30 }));
    }
  }

  if (r.projects.length) {
    children.push(heading(t.projects));
    for (const pr of r.projects) {
      children.push(p([run(pr.name, { bold: true }), ...(pr.link ? [run(`  ${pr.link}`, { size: 19, color: "444444" })] : [])], { before: 80, after: 20 }));
      if (pr.description) children.push(p([run(pr.description)], { after: 20 }));
      if (pr.technologies.length) children.push(p([run(pr.technologies.join(", "), { italics: true, size: 19 })], { after: 60 }));
    }
  }

  if (r.education.length) {
    children.push(heading(t.education));
    for (const e of r.education) {
      children.push(p([run(e.degree, { bold: true })], { before: 80, after: 20 }));
      children.push(p([run([e.institution, e.location, e.dates].filter(Boolean).join("  |  "), { size: 19 })], { after: 40 }));
      if (e.details) children.push(p([run(e.details, { size: 19 })], { after: 40 }));
    }
  }

  if (r.certifications.length) {
    children.push(heading(t.certifications));
    for (const c of r.certifications) children.push(p([run([c.name, c.issuer, c.date].filter(Boolean).join(" — "))], { bullet: true, after: 30 }));
  }

  if (r.languages.length) {
    children.push(heading(t.languages), p([run(r.languages.map((l) => `${l.language} (${l.level})`).join(", "))]));
  }

  const doc = new Document({
    creator: r.name || "AI Job Hunter",
    title: `${r.name} — ${r.headline}`,
    sections: [{ properties: { page: { margin: { top: 850, bottom: 850, left: 1000, right: 1000 } } }, children }],
  });
  return Packer.toBuffer(doc);
}
