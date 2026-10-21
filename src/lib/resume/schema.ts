import { z } from "zod";

// What Claude returns, and what is stored after normalization. Every bullet
// says which profile bullets it was written from (sourceIds), so the
// validator can check it; roles, employers and dates are not part of this
// structure at all and always come from the profile.

export const TailoredBullet = z.object({
  text: z.string(),
  sourceIds: z.array(z.string()).describe("Ids of the profile bullets this bullet is based on, e.g. [\"e0.b1\"]"),
});

export const TailoredContentSchema = z.object({
  language: z.string().describe("ISO 639-1 code of the language the resume text is written in"),
  headline: z.string().describe("Professional title shown under the name"),
  summary: z.string(),
  skills: z.array(z.string()).describe("The candidate's skills, most relevant first"),
  experience: z.array(
    z.object({
      id: z.string().describe("Profile experience id, e.g. \"e0\""),
      include: z.boolean(),
      bullets: z.array(TailoredBullet),
    }),
  ),
  projects: z.array(z.object({ id: z.string(), include: z.boolean(), description: z.string() })),
  education: z.array(z.object({ id: z.string(), include: z.boolean() })),
  certifications: z.array(z.object({ id: z.string(), include: z.boolean() })),
  keywords: z.array(z.string()).describe("Keywords from the posting that the tailored resume uses"),
});

export type TailoredContent = z.infer<typeof TailoredContentSchema>;
export type TailoredBullet = z.infer<typeof TailoredBullet>;

export type FlagKind = "source" | "number" | "term" | "skill" | "headline" | "claim";

/** Something in the tailored resume that the profile doesn't back up. */
export interface HonestyFlag {
  /** Stable id (path + kind + text), so dismissals survive re-validation. */
  id: string;
  /** Where it is: "headline", "summary", "skills", "experience.e0.2", "projects.p1". */
  path: string;
  kind: FlagKind;
  text: string;
  message: string;
  origin: "rules" | "claude";
  dismissed: boolean;
}
