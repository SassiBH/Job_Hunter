import { describe, expect, it } from "vitest";
import { cleanProfile, emptyExperience, emptyProfile, ProfileSchema } from "@/schemas/profile";

describe("cleanProfile", () => {
  it("trims strings and drops blank entries", () => {
    const profile = {
      ...emptyProfile(),
      name: "  Ada Lovelace ",
      skills: { hard: [" TypeScript ", "", "  "], soft: [] },
      languages: [
        { language: " English ", level: "fluent" as const },
        { language: "", level: "basic" as const },
      ],
      experience: [
        { ...emptyExperience(), role: "Engineer", achievements: ["Shipped X", "", " "] },
        emptyExperience(),
      ],
    };
    const cleaned = cleanProfile(profile);
    expect(cleaned.name).toBe("Ada Lovelace");
    expect(cleaned.skills.hard).toEqual(["TypeScript"]);
    expect(cleaned.languages).toEqual([{ language: "English", level: "fluent" }]);
    expect(cleaned.experience).toHaveLength(1);
    expect(cleaned.experience[0].achievements).toEqual(["Shipped X"]);
  });

  it("produces a profile that still validates", () => {
    expect(ProfileSchema.safeParse(cleanProfile(emptyProfile())).success).toBe(true);
  });
});
