import { describe, expect, it, vi } from "vitest";
import type { ClassifiableOffer, HomeLocation } from "@/lib/classify/types";
import { classifyVisaRules } from "@/lib/classify/visa";
import { quoteIsInText, visaAiEvidence, type VisaAiResult } from "@/lib/classify/visaAi";
import { classifyWorkMode, homeFromPreferences } from "@/lib/classify/workMode";

vi.mock("@/lib/db", () => ({ db: {} }));
const { classifyOffer, contentHash, fingerprint } = await import("@/lib/classify");

const home: HomeLocation = homeFromPreferences({ homeCountry: "Tunisia", homeCity: "Tunis" });

const offer = (o: Partial<ClassifiableOffer>): ClassifiableOffer => ({
  source: "arbeitnow",
  title: "Frontend Developer",
  location: "Berlin",
  description: "",
  remoteHint: null,
  visaHint: null,
  ...o,
});

describe("work mode", () => {
  it("resolves the home country from preferences", () => {
    expect(home.countryCode).toBe("TN");
    expect(homeFromPreferences({ homeCountry: "", homeCity: "Sfax" }).countryCode).toBe("TN");
  });

  it("treats remote-only sources as remote and checks eligibility", () => {
    const r = classifyWorkMode(offer({ source: "remotive", remoteHint: true, location: "USA, Canada, USA timezones" }), home);
    expect(r).toMatchObject({ workMode: "remote", remoteScope: "restricted", remoteEligible: "no" });
    expect(r.evidence.find((e) => e.field === "workMode")?.text).toBe("Remotive only lists remote jobs");
  });

  it("marks a worldwide remote job eligible", () => {
    const r = classifyWorkMode(offer({ source: "remotive", remoteHint: true, location: "Worldwide" }), home);
    expect(r).toMatchObject({ remoteScope: "worldwide", remoteEligible: "yes", remoteRegions: "Worldwide" });
  });

  it("lets a restriction in the description override a worldwide location", () => {
    const r = classifyWorkMode(
      offer({
        source: "remotive",
        remoteHint: true,
        location: "Worldwide",
        description: "About the role.\nYou must be based in the United States or Canada to apply.",
      }),
      home,
    );
    expect(r).toMatchObject({ remoteScope: "restricted", remoteEligible: "no" });
    expect(r.evidence.find((e) => e.field === "remoteScope")?.text).toMatch(/must be based in the United States/);
  });

  it("reads 'worldwide' only when it's about where you can work from", () => {
    const remote = (description: string, location = "Remote") =>
      classifyWorkMode(offer({ source: "remoteok", remoteHint: true, location, description }), home);
    expect(remote("Trusted by over 700 organizations worldwide.").remoteScope).toBe("unknown");
    expect(remote("We help game studios worldwide.").remoteScope).toBe("unknown");
    expect(remote("Location: Worldwide | Remote").remoteScope).toBe("worldwide");
    expect(remote("We are hiring worldwide.").remoteScope).toBe("worldwide");
    const northAmerica = remote("Work from anywhere in Canada and USA");
    expect(northAmerica).toMatchObject({ remoteScope: "restricted", remoteEligible: "no" });
  });

  it("doesn't let working hours narrow a worldwide location", () => {
    const r = classifyWorkMode(
      offer({
        source: "remotive",
        remoteHint: true,
        location: "Worldwide",
        description: "The schedule for the first four weeks of our training period is 10 AM - 6 PM EST.",
      }),
      home,
    );
    expect(r).toMatchObject({ remoteScope: "worldwide", remoteEligible: "yes" });
  });

  it("detects remote from location or a strong description phrase, not from perks", () => {
    expect(classifyWorkMode(offer({ location: "Remote" }), home).workMode).toBe("remote");
    expect(classifyWorkMode(offer({ description: "This is a fully remote role across Europe." }), home).workMode).toBe("remote");
    const perk = classifyWorkMode(offer({ description: "Benefits: remote work options and a gym." }), home);
    expect(perk.workMode).toBe("relocation");
  });

  it("classifies on-site jobs as local or relocation by country", () => {
    expect(classifyWorkMode(offer({ location: "Tunis" }), home)).toMatchObject({ workMode: "local", country: "TN" });
    const abroad = classifyWorkMode(offer({ location: "Amsterdam", remoteHint: false }), home);
    expect(abroad).toMatchObject({ workMode: "relocation", country: "NL", arrangement: "onsite" });
  });

  it("detects hybrid arrangements", () => {
    const r = classifyWorkMode(offer({ description: "We work hybrid: 2 days per week in the office." }), home);
    expect(r.arrangement).toBe("hybrid");
  });

  it("falls back to the source's default country with low confidence", () => {
    const r = classifyWorkMode(offer({ location: "Not specified", remoteHint: false }), home);
    expect(r).toMatchObject({ workMode: "relocation", country: "DE" });
    expect(r.evidence.find((e) => e.field === "country")).toMatchObject({ method: "source_default", confidence: "low" });
  });

  it("is unknown when the location can't be placed or there is no home country", () => {
    expect(classifyWorkMode(offer({ source: "remoteok", location: "Atlantis" }), home).workMode).toBe("unknown");
    const noHome = homeFromPreferences({ homeCountry: "", homeCity: "" });
    const r = classifyWorkMode(offer({ location: "Berlin" }), noHome);
    expect(r.workMode).toBe("unknown");
    expect(r.evidence.at(-1)?.text).toMatch(/Set your home country/);
  });
});

describe("visa rules", () => {
  const visa = (description: string, visaHint: boolean | null = null) =>
    classifyVisaRules(offer({ description, visaHint }), "Arbeitnow");

  it.each([
    "We offer visa sponsorship and relocation support.",
    "We can sponsor your work permit.",
    "Our team will help you with your visa application.",
    "EU Blue Card support available.",
    "Wir bieten Unterstützung bei der Arbeitserlaubnis.",
    "Nous proposons un accompagnement pour l'obtention du visa.",
  ])("yes: %s", (text) => {
    const r = visa(text);
    expect(r.label).toBe("yes");
    expect(r.evidence[0]).toMatchObject({ method: "description", text, confidence: "high" });
  });

  it.each([
    "Unfortunately we cannot offer visa sponsorship.",
    "We are not able to sponsor visas for this role.",
    "You must already have the right to work in the UK.",
    "Candidates must be legally authorized to work in the United States.",
    "Applicants must hold a valid work permit for Germany.",
    "A valid EU work permit is required.",
    "Eine gültige Arbeitserlaubnis ist erforderlich.",
    "Pas de parrainage de visa possible.",
    "We do not provide visa assistance, and our cooperation model does not include employee benefits.",
    "We are not currently providing visa sponsorship for this position.",
    "Candidates must be authorized to work in the United States without current or future employer sponsorship.",
  ])("no: %s", (text) => {
    expect(visa(text).label).toBe("no");
  });

  it("a negation in a different clause doesn't flip a positive", () => {
    expect(visa("If you don't have a work permit yet, we offer visa sponsorship.").label).toBe("yes");
  });

  it("a yes for one country and a no for others is left to Claude", () => {
    const r = visa("We can sponsor visas to Germany; for any other country, you need to have existing right to work.");
    expect(r).toMatchObject({ label: "unknown", ambiguous: true });
  });

  it("a negative sentence wins over the API flag", () => {
    expect(visa("We do not offer visa sponsorship.", true).label).toBe("no");
  });

  it("uses the API flag when the text says nothing", () => {
    const r = visa("Great team, great product.", true);
    expect(r.label).toBe("yes");
    expect(r.evidence[0]).toMatchObject({ method: "api_flag", confidence: "medium", text: "Listed in Arbeitnow's visa-sponsorship feed" });
  });

  it("relocation help alone is ambiguous, not a yes", () => {
    const r = visa("We provide a generous relocation package.");
    expect(r).toMatchObject({ label: "unknown", ambiguous: true });
  });

  it("conflicting statements are ambiguous", () => {
    const r = visa("We offer visa sponsorship for senior roles.\nJunior candidates must already have the right to work in Germany.");
    expect(r).toMatchObject({ label: "unknown", ambiguous: true });
    expect(r.mentions).toHaveLength(2);
  });

  it("no mention at all is unknown and not worth asking Claude", () => {
    expect(visa("We build bikes.")).toMatchObject({ label: "unknown", ambiguous: false, mentions: [] });
  });
});

describe("Claude visa fallback", () => {
  const ai = (o: Partial<VisaAiResult>): VisaAiResult => ({
    hash: "h",
    label: "yes",
    quote: "We sponsor visas.",
    quoteFound: true,
    explanation: "Explicit sponsorship.",
    ...o,
  });

  it("checks that the quote is really in the listing", () => {
    expect(quoteIsInText("we  sponsor\nvisas", "Hello. We sponsor visas. Bye")).toBe(true);
    expect(quoteIsInText("We sponsor everyone", "We sponsor visas.")).toBe(false);
    expect(quoteIsInText("", "anything")).toBe(false);
  });

  it("downgrades confidence and warns when the quote isn't found", () => {
    expect(visaAiEvidence(ai({}))).toMatchObject({ method: "claude", confidence: "medium" });
    const e = visaAiEvidence(ai({ quoteFound: false }));
    expect(e.confidence).toBe("low");
    expect(e.text).toMatch(/not found verbatim/);
  });

  it("asks Claude only for ambiguous offers where visa matters, and uses a cached answer", () => {
    const relocation = offer({ location: "Amsterdam", description: "We provide a relocation package." });
    const first = classifyOffer(relocation, home, null);
    expect(first).toMatchObject({ visaSponsorship: "unknown", needsClaude: true });

    const cached = classifyOffer(relocation, home, ai({ hash: contentHash(relocation), label: "no", quote: "" }));
    expect(cached).toMatchObject({ visaSponsorship: "no", needsClaude: false });

    // Remote jobs don't need a visa: no Claude call.
    const remote = classifyOffer({ ...relocation, source: "remotive", remoteHint: true }, home, null);
    expect(remote.needsClaude).toBe(false);
  });

  it("fingerprint changes with the listing or the home location", () => {
    const o = offer({});
    expect(fingerprint(o, home)).toBe(fingerprint({ ...o }, home));
    expect(fingerprint({ ...o, description: "changed" }, home)).not.toBe(fingerprint(o, home));
    expect(fingerprint(o, homeFromPreferences({ homeCountry: "Germany", homeCity: "" }))).not.toBe(fingerprint(o, home));
  });
});
