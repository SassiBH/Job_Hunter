import { describe, expect, it } from "vitest";
import { linkedInLinks, linkedInSearchUrl } from "@/components/jobs/LinkedInCard";
import { PreferencesSchema } from "@/schemas/preferences";

const prefs = PreferencesSchema.parse({
  targetTitles: ["Frontend Developer"],
  homeCountry: "Tunisia",
  homeCity: "Tunis",
  workLanguages: ["English"],
  relocationCountries: ["Germany", "France"],
  minSalary: null,
  salaryCurrency: "EUR",
  seniority: "senior",
});

describe("LinkedIn search links", () => {
  it("builds a past-week, newest-first search; remote adds LinkedIn's remote filter", () => {
    const url = new URL(linkedInSearchUrl("Frontend Developer", "Worldwide", true));
    expect(url.origin + url.pathname).toBe("https://www.linkedin.com/jobs/search/");
    expect(Object.fromEntries(url.searchParams)).toEqual({ keywords: "Frontend Developer", location: "Worldwide", f_TPR: "r604800", sortBy: "DD", f_WT: "2" });
    expect(new URL(linkedInSearchUrl("Dev", "Tunisia")).searchParams.has("f_WT")).toBe(false);
  });

  it("follows the chosen kind of offer", () => {
    const labels = (mode: Parameters<typeof linkedInLinks>[1]) => linkedInLinks(prefs, mode).map((l) => l.label);
    expect(labels("")).toEqual([
      "Frontend Developer · Remote",
      "Frontend Developer · Tunisia",
      "Frontend Developer · Germany",
      "Frontend Developer · France",
    ]);
    expect(labels("local")).toEqual(["Frontend Developer · Tunisia"]);
    expect(labels("remote")).toEqual(["Frontend Developer · Remote"]);
    expect(labels("relocation")).toEqual(["Frontend Developer · Germany", "Frontend Developer · France"]);
    expect(linkedInLinks({ ...prefs, targetTitles: [] }, "")).toEqual([]);
  });
});
