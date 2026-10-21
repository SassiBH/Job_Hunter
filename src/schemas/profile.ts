import { z } from "zod";

// The profile schema doubles as the Claude structured-output schema, so it
// sticks to what structured outputs support: every field is required (empty
// string / empty array when unknown), no min/max constraints.

export const LanguageLevel = z.enum([
  "native",
  "fluent",
  "advanced",
  "intermediate",
  "basic",
]);

export const ExperienceSchema = z.object({
  role: z.string(),
  company: z.string(),
  location: z.string(),
  startDate: z.string().describe("YYYY-MM or YYYY, empty if unknown"),
  endDate: z.string().describe('YYYY-MM, YYYY, "Present", or empty'),
  achievements: z.array(z.string()),
});

export const EducationSchema = z.object({
  degree: z.string(),
  field: z.string(),
  institution: z.string(),
  location: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  details: z.string(),
});

export const CertificationSchema = z.object({
  name: z.string(),
  issuer: z.string(),
  date: z.string(),
});

export const ProjectSchema = z.object({
  name: z.string(),
  description: z.string(),
  technologies: z.array(z.string()),
  link: z.string(),
});

export const ProfileSchema = z.object({
  name: z.string(),
  title: z.string().describe("Current or most recent professional title"),
  summary: z.string(),
  contact: z.object({
    email: z.string(),
    phone: z.string(),
    location: z.string().describe("City, country as written on the resume"),
    linkedin: z.string(),
    website: z.string(),
    github: z.string(),
  }),
  skills: z.object({
    hard: z.array(z.string()),
    soft: z.array(z.string()),
  }),
  languages: z.array(
    z.object({
      language: z.string(),
      level: LanguageLevel,
    }),
  ),
  experience: z.array(ExperienceSchema),
  education: z.array(EducationSchema),
  certifications: z.array(CertificationSchema),
  projects: z.array(ProjectSchema),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type Certification = z.infer<typeof CertificationSchema>;
export type Project = z.infer<typeof ProjectSchema>;

export function emptyProfile(): Profile {
  return {
    name: "",
    title: "",
    summary: "",
    contact: { email: "", phone: "", location: "", linkedin: "", website: "", github: "" },
    skills: { hard: [], soft: [] },
    languages: [],
    experience: [],
    education: [],
    certifications: [],
    projects: [],
  };
}

export const emptyExperience = (): Experience => ({
  role: "",
  company: "",
  location: "",
  startDate: "",
  endDate: "",
  achievements: [],
});

export const emptyEducation = (): Education => ({
  degree: "",
  field: "",
  institution: "",
  location: "",
  startDate: "",
  endDate: "",
  details: "",
});

export const emptyCertification = (): Certification => ({ name: "", issuer: "", date: "" });

export const emptyProject = (): Project => ({
  name: "",
  description: "",
  technologies: [],
  link: "",
});

/** Trim strings and drop blank list entries before saving. */
export function cleanProfile(profile: Profile): Profile {
  const t = (s: string) => s.trim();
  const list = (xs: string[]) => xs.map(t).filter(Boolean);
  return {
    ...profile,
    name: t(profile.name),
    title: t(profile.title),
    summary: t(profile.summary),
    contact: Object.fromEntries(
      Object.entries(profile.contact).map(([k, v]) => [k, t(v)]),
    ) as Profile["contact"],
    skills: { hard: list(profile.skills.hard), soft: list(profile.skills.soft) },
    languages: profile.languages
      .map((l) => ({ ...l, language: t(l.language) }))
      .filter((l) => l.language),
    experience: profile.experience
      .map((e) => ({ ...e, achievements: list(e.achievements) }))
      .filter((e) => t(e.role) || t(e.company)),
    education: profile.education.filter((e) => t(e.degree) || t(e.institution)),
    certifications: profile.certifications.filter((c) => t(c.name)),
    projects: profile.projects
      .map((p) => ({ ...p, technologies: list(p.technologies) }))
      .filter((p) => t(p.name)),
  };
}
