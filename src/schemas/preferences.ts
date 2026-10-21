import { z } from "zod";

export const Seniority = z.enum(["intern", "junior", "mid", "senior", "lead", "any"]);

export const PreferencesSchema = z.object({
  targetTitles: z.array(z.string()),
  homeCountry: z.string(),
  homeCity: z.string(),
  workLanguages: z.array(z.string()),
  relocationCountries: z.array(z.string()),
  minSalary: z.number().int().nonnegative().nullable(),
  salaryCurrency: z.string(),
  seniority: Seniority,
});

export type Preferences = z.infer<typeof PreferencesSchema>;

export function defaultPreferences(): Preferences {
  return {
    targetTitles: [],
    homeCountry: "",
    homeCity: "",
    workLanguages: [],
    relocationCountries: [],
    minSalary: null,
    salaryCurrency: "EUR",
    seniority: "any",
  };
}
