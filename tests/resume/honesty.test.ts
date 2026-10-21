import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";
import { normalizeContent, profileWithIds } from "@/lib/resume/ids";
import { resolveResume } from "@/lib/resume/resolve";
import type { TailoredContent } from "@/lib/resume/schema";
import { looksTechnical, mergeFlags, validateRules } from "@/lib/resume/validate";
import { emptyEducation, emptyExperience, emptyProfile, type Profile } from "@/schemas/profile";

vi.mock("@/lib/db", () => ({ db: {} }));

const profile: Profile = {
  ...emptyProfile(),
  name: "Ada Lovelace",
  title: "Frontend Developer",
  summary: "Frontend developer focused on design systems.",
  contact: { email: "ada@example.test", phone: "", location: "Tunis, Tunisia", linkedin: "", website: "", github: "" },
  skills: { hard: ["React", "TypeScript", "Node.js", "SQL"], soft: ["Mentoring"] },
  languages: [{ language: "English", level: "fluent" }],
  experience: [
    {
      ...emptyExperience(),
      role: "Frontend Developer",
      company: "Acme",
      startDate: "2021-03",
      endDate: "Present",
      achievements: ["Built a React design system used by 4 product teams", "Cut page load time by 35% with code splitting"],
    },
    { ...emptyExperience(), role: "Web Intern", company: "Globex", startDate: "2020", endDate: "2021", achievements: ["Maintained the marketing site in PHP"] },
  ],
  education: [{ ...emptyEducation(), degree: "BSc", field: "Computer Science", institution: "University of Tunis", endDate: "2020" }],
};
const prefs = { targetTitles: ["Frontend Engineer"] };
const posting = "We need React, TypeScript, Kubernetes and AWS. You will lead a team of 8.";

const base = (): TailoredContent => ({
  language: "en",
  headline: "Frontend Engineer",
  summary: "Frontend developer who built a React design system used by 4 product teams.",
  skills: ["React", "TypeScript", "SQL"],
  experience: [
    {
      id: "e0",
      include: true,
      bullets: [
        { text: "Cut page load time by 35% through code splitting in React", sourceIds: ["e0.b1"] },
        { text: "Built a React design system adopted by 4 product teams", sourceIds: ["e0.b0"] },
      ],
    },
    { id: "e1", include: false, bullets: [{ text: "Maintained the marketing site in PHP", sourceIds: ["e1.b0"] }] },
  ],
  projects: [],
  education: [{ id: "d0", include: true }],
  certifications: [],
  keywords: ["React", "TypeScript"],
});

const validate = (content: TailoredContent) => validateRules({ profile, prefs, content, posting });

describe("rule-based honesty validator", () => {
  it("accepts honest rewording, reordering and omission", () => {
    expect(validate(base())).toEqual([]);
  });

  it("flags invented numbers and numbers moved between bullets", () => {
    const c = base();
    c.experience[0].bullets[0].text = "Cut page load time by 50% through code splitting";
    c.experience[0].bullets[1].text = "Built a design system used by 35 teams";
    const flags = validate(c);
    expect(flags.map((f) => [f.path, f.kind, f.text])).toEqual([
      ["experience.e0.0", "number", "50"],
      ["experience.e0.1", "number", "35"],
    ]);
    expect(flags[0].message).toMatch(/isn't in your profile/);
    expect(flags[1].message).toMatch(/isn't in the source bullet/);
  });

  it("flags tools copied from the posting, and says so", () => {
    const c = base();
    c.experience[0].bullets[0].text = "Deployed React apps on Kubernetes and AWS";
    const flags = validate(c);
    expect(flags.map((f) => f.text).sort()).toEqual(["AWS", "Kubernetes"]);
    expect(flags[0].message).toMatch(/from the job posting/);
  });

  it("flags skills that aren't yours", () => {
    const c = base();
    c.skills = ["React", "Kubernetes", "Mentoring"];
    expect(validate(c).map((f) => [f.kind, f.text])).toEqual([["skill", "Kubernetes"]]);
  });

  it("flags bullets without a source or taken from another role", () => {
    const c = base();
    c.experience[0].bullets.push({ text: "Led the frontend guild", sourceIds: [] });
    c.experience[0].bullets.push({ text: "Maintained the marketing site", sourceIds: ["e1.b0"] });
    const kinds = validate(c).filter((f) => f.kind === "source").map((f) => f.message);
    expect(kinds).toEqual([
      "This bullet isn't based on any bullet in your profile.",
      "This bullet uses an achievement from a different role.",
    ]);
  });

  it("flags added seniority in the headline but allows target titles", () => {
    expect(validate({ ...base(), headline: "Frontend Engineer" })).toEqual([]);
    expect(validate({ ...base(), headline: "Senior Frontend Engineer" }).map((f) => f.text)).toEqual(["senior"]);
  });

  it("doesn't flag ordinary words in other languages (e.g. capitalized German nouns)", () => {
    const c = base();
    c.language = "de";
    c.summary = "Frontend-Entwicklerin mit Erfahrung im Aufbau eines Design-Systems mit React für 4 Produktteams.";
    expect(validate(c)).toEqual([]);
  });

  it("recognizes technical-looking words", () => {
    for (const w of ["TypeScript", "AWS", "APIs", "Node.js", "C#", "S3", "k8s", "GraphQL"]) expect(looksTechnical(w)).toBe(true);
    for (const w of ["Erfahrung", "Built", "teams", "Produktteams", "I", "Frontend-Entwicklerin"]) expect(looksTechnical(w)).toBe(false);
    // Tool names that look like ordinary words are known by name.
    for (const w of ["Kubernetes", "Docker", "Python", "Figma"]) expect(looksTechnical(w)).toBe(true);
    // Everyday words that are also tool names are not.
    for (const w of ["less", "rest", "express", "spring", "unity", "Excel"]) expect(looksTechnical(w)).toBe(false);
  });
});

describe("normalization and merging", () => {
  it("drops unknown ids, keeps every role in profile order, and only real source ids", () => {
    const raw = base();
    raw.experience = [
      { id: "e9", include: true, bullets: [{ text: "Invented role", sourceIds: [] }] },
      { id: "e0", include: true, bullets: [{ text: "x", sourceIds: ["e0.b0", "nope", "e0.b0"] }] },
    ];
    raw.education = [];
    const n = normalizeContent(raw, profile);
    expect(n.experience.map((e) => [e.id, e.include])).toEqual([["e0", true], ["e1", false]]);
    expect(n.experience[0].bullets[0].sourceIds).toEqual(["e0.b0"]);
    // A role Claude left out keeps its original bullets, excluded.
    expect(n.experience[1].bullets[0].text).toBe("Maintained the marketing site in PHP");
    expect(n.education).toEqual([{ id: "d0", include: true }]);
  });

  it("keeps dismissals and drops Claude flags whose text was edited away", () => {
    const content = base();
    const ruleFlag = { id: "r1", path: "summary", kind: "number" as const, text: "9", message: "", origin: "rules" as const, dismissed: false };
    const claudeKept = { id: "c1", path: "experience.e0.1", kind: "claim" as const, text: "adopted by 4", message: "", origin: "claude" as const, dismissed: true };
    const claudeGone = { id: "c2", path: "summary", kind: "claim" as const, text: "led the team", message: "", origin: "claude" as const, dismissed: false };
    const merged = mergeFlags([ruleFlag], [{ ...ruleFlag, dismissed: true }, claudeKept, claudeGone], content);
    expect(merged.map((f) => [f.id, f.dismissed])).toEqual([["r1", true], ["c1", true]]);
  });

  it("gives every profile item an id for the prompt", () => {
    const p = profileWithIds(profile);
    expect(p.experience[0].bullets.map((b) => b.id)).toEqual(["e0.b0", "e0.b1"]);
    expect(p.education[0].id).toBe("d0");
  });
});

describe("resolved resume and export", () => {
  it("takes facts from the profile, text from the tailored content", () => {
    const r = resolveResume(profile, { ...base(), language: "de" });
    expect(r.experience).toEqual([
      {
        role: "Frontend Developer",
        company: "Acme",
        location: "",
        dates: "2021-03 – heute",
        bullets: ["Cut page load time by 35% through code splitting in React", "Built a React design system adopted by 4 product teams"],
      },
    ]);
    expect(r.languages).toEqual([{ language: "English", level: "Fließend" }]);
    expect(r.education[0].degree).toBe("BSc, Computer Science");
  });

  it("exports DOCX and PDF with localized headings", async () => {
    const r = resolveResume(profile, { ...base(), language: "de" });
    const { resumeToDocx } = await import("@/lib/resume/export/docx");
    const { resumeToPdf } = await import("@/lib/resume/export/pdf");
    const docx = (await mammoth.extractRawText({ buffer: await resumeToDocx(r) })).value;
    const pdf = (await extractText(await getDocumentProxy(new Uint8Array(await resumeToPdf(r))), { mergePages: true })).text;
    for (const text of [docx, pdf]) {
      expect(text).toContain("Ada Lovelace");
      expect(text).toMatch(/BERUFSERFAHRUNG|Berufserfahrung/);
      expect(text).toContain("Frontend Developer — Acme");
      expect(text).toContain("35%");
      expect(text).not.toContain("Globex");
    }
  }, 30000);
});
