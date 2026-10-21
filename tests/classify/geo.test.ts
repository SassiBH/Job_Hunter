import { describe, expect, it } from "vitest";
import {
  describeScope,
  findCountries,
  findCountry,
  parseRemoteScope,
  parseTimezones,
  remoteEligibility,
} from "@/lib/classify/geo";

describe("findCountry", () => {
  it.each([
    ["Berlin", "DE"],
    ["München, Bayern", "DE"],
    ["Darmstadt", "DE"],
    ["Amsterdam", "NL"],
    ["Tunis, Tunisia", "TN"],
    ["Toronto, Toronto, Ontario, Canada", "CA"],
    ["Austin, TX", "US"],
    ["New York, New York, United States", "US"],
    ["Kolkata, Kolkata, West Bengal, India", "IN"],
    ["Dubai - UAE", "AE"],
    ["Zürich", "CH"],
    ["الجزائر", "DZ"],
  ])("%s -> %s", (text, code) => {
    expect(findCountry(text)?.code).toBe(code);
  });

  it("prefers an explicit country over a city", () => {
    // "Cambridge" is a UK city, but the text names the US.
    expect(findCountry("Cambridge, Massachusetts, United States")?.code).toBe("US");
  });

  it("does not match common words or lowercase abbreviations", () => {
    expect(findCountry("join us for coffee")).toBeNull();
    expect(findCountry("Long Island")?.code).not.toBe("IS");
    expect(findCountry("Not specified")).toBeNull();
  });

  it("lists every country once, in order", () => {
    expect(findCountries("USA, Canada, USA timezones").map((m) => m.code)).toEqual(["US", "CA"]);
  });
});

describe("parseTimezones", () => {
  it("reads ranges, single offsets with spread, and named zones", () => {
    expect(parseTimezones("UTC-1 to UTC+3")).toEqual([[-1, 3]]);
    expect(parseTimezones("GMT+2 ± 3 hours")).toEqual([[-1, 5]]);
    expect(parseTimezones("CET")).toEqual([[0, 2]]);
    expect(parseTimezones("USA timezones")).toEqual([[-10, -4]]);
    expect(parseTimezones("between EST and PST")).toEqual([[-8, -5]]);
  });

  it("ignores lowercase two-letter words that look like zones", () => {
    expect(parseTimezones("we meet at the office")).toEqual([]);
  });
});

describe("parseRemoteScope", () => {
  it("parses source location strings", () => {
    expect(parseRemoteScope("Worldwide").worldwide).toBe(true);
    const europe = parseRemoteScope("Europe, UTC-1 to UTC+3");
    expect(europe.regions).toEqual(["europe"]);
    expect(europe.timezones).toEqual([[-1, 3]]);
    // "USA timezones" is a time range, not a second US mention.
    expect(parseRemoteScope("USA, Canada, USA timezones")).toMatchObject({ countries: ["US", "CA"], timezones: [[-10, -4]] });
  });

  it("describes a scope for display", () => {
    expect(describeScope(parseRemoteScope("Europe, UTC-1 to UTC+3"))).toBe("Europe, UTC−1 to UTC+3");
  });
});

describe("remoteEligibility", () => {
  const tn = "TN";
  it("accepts worldwide, listed countries, regions and overlapping time zones", () => {
    expect(remoteEligibility(parseRemoteScope("Worldwide"), tn).eligible).toBe("yes");
    expect(remoteEligibility(parseRemoteScope("Tunisia, Morocco"), tn).eligible).toBe("yes");
    expect(remoteEligibility(parseRemoteScope("EMEA"), tn).eligible).toBe("yes");
    expect(remoteEligibility(parseRemoteScope("UTC-1 to UTC+3"), tn).eligible).toBe("yes");
  });

  it("rejects scopes that exclude the home country", () => {
    const usa = remoteEligibility(parseRemoteScope("USA, Canada, USA timezones"), tn);
    expect(usa.eligible).toBe("no");
    expect(usa.why).toBe("Restricted to United States, Canada, UTC−10 to UTC−4");
    // Europe as a region does not include Tunisia, but CET hours overlap.
    expect(remoteEligibility(parseRemoteScope("Europe"), tn).eligible).toBe("no");
    expect(remoteEligibility(parseRemoteScope("Europe, CET"), tn).eligible).toBe("yes");
  });

  it("is unknown without a scope or a home country", () => {
    expect(remoteEligibility(parseRemoteScope("Remote"), tn).eligible).toBe("unknown");
    expect(remoteEligibility(parseRemoteScope("USA"), null).eligible).toBe("unknown");
  });
});
