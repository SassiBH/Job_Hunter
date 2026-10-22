import { describe, expect, it } from "vitest";
import { externalSearchLinks, linkedInLinks, linkedInSearchUrl, relocateMeUrl, welcomeToTheJungleUrl } from "@/components/jobs/ExternalSearchCard";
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

describe("Other job sites", () => {
  it("builds Welcome to the Jungle and Relocate.me searches", () => {
    expect(welcomeToTheJungleUrl("Frontend Developer")).toBe("https://www.welcometothejungle.com/en/jobs?query=Frontend+Developer");
    expect(new URL(welcomeToTheJungleUrl("Dev", true)).searchParams.get("refinementList[remote][]")).toBe("fulltime");
    expect(relocateMeUrl("Frontend Developer")).toBe("https://relocate.me/search?query=Frontend+Developer");
  });

  it("only lists the sites that fit the chosen kind of offer", () => {
    const sites = (mode: Parameters<typeof externalSearchLinks>[1]) => externalSearchLinks(prefs, mode).map((s) => s.site);
    expect(sites("")).toEqual(["LinkedIn", "Welcome to the Jungle", "Relocate.me"]);
    expect(sites("local")).toEqual(["LinkedIn"]);
    expect(sites("remote")).toEqual(["LinkedIn", "Welcome to the Jungle"]);
    expect(sites("relocation")).toEqual(["LinkedIn", "Welcome to the Jungle", "Relocate.me"]);
    expect(externalSearchLinks(prefs, "remote")[1].links[0].label).toBe("Frontend Developer · Remote");
    expect(externalSearchLinks({ ...prefs, targetTitles: [] }, "")).toEqual([]);
  });
});
