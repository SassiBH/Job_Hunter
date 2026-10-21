import type { Profile } from "@/schemas/profile";
import { certId, educationId, expId, projectId } from "./ids";
import type { TailoredContent } from "./schema";

// Combine tailored text with the facts from the profile snapshot. Everything
// factual (employers, roles, dates, degrees, institutions) comes from the
// profile here, so the export can't contain anything Claude invented there.

export interface ResolvedResume {
  language: string;
  name: string;
  headline: string;
  contact: string[];
  summary: string;
  skills: string[];
  experience: { role: string; company: string; location: string; dates: string; bullets: string[] }[];
  projects: { name: string; description: string; technologies: string[]; link: string }[];
  education: { degree: string; institution: string; location: string; dates: string; details: string }[];
  certifications: { name: string; issuer: string; date: string }[];
  languages: { language: string; level: string }[];
}

const PRESENT: Record<string, string> = {
  en: "Present", fr: "Présent", de: "heute", es: "Actualidad", it: "Presente",
  nl: "Heden", pt: "Atual", pl: "obecnie", ar: "حتى الآن",
};

const LEVELS: Record<string, Record<string, string>> = {
  en: { native: "Native", fluent: "Fluent", advanced: "Advanced", intermediate: "Intermediate", basic: "Basic" },
  fr: { native: "Langue maternelle", fluent: "Courant", advanced: "Avancé", intermediate: "Intermédiaire", basic: "Notions" },
  de: { native: "Muttersprache", fluent: "Fließend", advanced: "Sehr gut", intermediate: "Gut", basic: "Grundkenntnisse" },
  es: { native: "Nativo", fluent: "Fluido", advanced: "Avanzado", intermediate: "Intermedio", basic: "Básico" },
  it: { native: "Madrelingua", fluent: "Fluente", advanced: "Avanzato", intermediate: "Intermedio", basic: "Base" },
  nl: { native: "Moedertaal", fluent: "Vloeiend", advanced: "Gevorderd", intermediate: "Gemiddeld", basic: "Basis" },
  pt: { native: "Nativo", fluent: "Fluente", advanced: "Avançado", intermediate: "Intermediário", basic: "Básico" },
  pl: { native: "Ojczysty", fluent: "Biegły", advanced: "Zaawansowany", intermediate: "Średniozaawansowany", basic: "Podstawowy" },
  ar: { native: "اللغة الأم", fluent: "بطلاقة", advanced: "متقدم", intermediate: "متوسط", basic: "مبتدئ" },
};

function dates(start: string, end: string, language: string): string {
  const e = /^present$/i.test(end.trim()) ? (PRESENT[language] ?? PRESENT.en) : end;
  return [start, e].filter(Boolean).join(" – ");
}

export function resolveResume(profile: Profile, content: TailoredContent): ResolvedResume {
  const lang = content.language;
  const exp = new Map(content.experience.map((e) => [e.id, e]));
  const proj = content.projects;
  const edu = new Map(content.education.map((e) => [e.id, e]));
  const certs = new Map(content.certifications.map((c) => [c.id, c]));
  const c = profile.contact;

  return {
    language: lang,
    name: profile.name,
    headline: content.headline || profile.title,
    contact: [c.location, c.email, c.phone, c.linkedin, c.github, c.website].map((s) => s.trim()).filter(Boolean),
    summary: content.summary,
    skills: content.skills,
    experience: profile.experience.flatMap((e, i) => {
      const t = exp.get(expId(i));
      if (t && !t.include) return [];
      return [{
        role: e.role,
        company: e.company,
        location: e.location,
        dates: dates(e.startDate, e.endDate, lang),
        bullets: t ? t.bullets.map((b) => b.text) : e.achievements,
      }];
    }),
    projects: proj.flatMap((p) => {
      const original = profile.projects.find((_, i) => projectId(i) === p.id);
      return p.include && original ? [{ name: original.name, description: p.description, technologies: original.technologies, link: original.link }] : [];
    }),
    education: profile.education.flatMap((e, i) =>
      edu.get(educationId(i))?.include === false
        ? []
        : [{ degree: [e.degree, e.field].filter(Boolean).join(", "), institution: e.institution, location: e.location, dates: dates(e.startDate, e.endDate, lang), details: e.details }],
    ),
    certifications: profile.certifications.flatMap((cert, i) => (certs.get(certId(i))?.include === false ? [] : [cert])),
    languages: profile.languages.map((l) => ({ language: l.language, level: (LEVELS[lang] ?? LEVELS.en)[l.level] ?? l.level })),
  };
}

export const SECTION_TITLES: Record<string, Record<"summary" | "skills" | "experience" | "projects" | "education" | "certifications" | "languages", string>> = {
  en: { summary: "Summary", skills: "Skills", experience: "Professional Experience", projects: "Projects", education: "Education", certifications: "Certifications", languages: "Languages" },
  fr: { summary: "Profil", skills: "Compétences", experience: "Expérience professionnelle", projects: "Projets", education: "Formation", certifications: "Certifications", languages: "Langues" },
  de: { summary: "Profil", skills: "Kenntnisse", experience: "Berufserfahrung", projects: "Projekte", education: "Ausbildung", certifications: "Zertifikate", languages: "Sprachen" },
  es: { summary: "Perfil", skills: "Habilidades", experience: "Experiencia profesional", projects: "Proyectos", education: "Formación", certifications: "Certificaciones", languages: "Idiomas" },
  it: { summary: "Profilo", skills: "Competenze", experience: "Esperienza professionale", projects: "Progetti", education: "Formazione", certifications: "Certificazioni", languages: "Lingue" },
  nl: { summary: "Profiel", skills: "Vaardigheden", experience: "Werkervaring", projects: "Projecten", education: "Opleiding", certifications: "Certificeringen", languages: "Talen" },
  pt: { summary: "Perfil", skills: "Competências", experience: "Experiência profissional", projects: "Projetos", education: "Formação", certifications: "Certificações", languages: "Idiomas" },
  pl: { summary: "Podsumowanie", skills: "Umiejętności", experience: "Doświadczenie zawodowe", projects: "Projekty", education: "Wykształcenie", certifications: "Certyfikaty", languages: "Języki" },
  ar: { summary: "نبذة", skills: "المهارات", experience: "الخبرة المهنية", projects: "المشاريع", education: "التعليم", certifications: "الشهادات", languages: "اللغات" },
};

export function sectionTitles(language: string) {
  return SECTION_TITLES[language] ?? SECTION_TITLES.en;
}

export { certId, educationId, expId, projectId };
