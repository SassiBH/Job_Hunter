import {
  countryName,
  describeScope,
  emptyScope,
  findCountry,
  mergeScopes,
  parseRemoteScope,
  remoteEligibility,
  scopeIsEmpty,
  type RemoteScope,
} from "./geo";
import { findSentence, splitSentences, trimEvidence } from "./sentences";
import type { Arrangement, ClassifiableOffer, Classification, Evidence, HomeLocation, WorkMode } from "./types";

// Sources that only publish remote jobs.
const REMOTE_ONLY_SOURCES: Record<string, string> = {
  remotive: "Remotive only lists remote jobs",
  remoteok: "Remote OK only lists remote jobs",
};

// Sources whose listings are mostly in one country, used when a location is missing.
const SOURCE_DEFAULT_COUNTRY: Record<string, string> = { arbeitnow: "DE" };

const REMOTE_WORD = /\bremote\b(?![- ](?:sensing|control|monitoring|patient))|\bhome[- ]?office\b|\bt[ée]l[ée]travail\b|\bwork from home\b/i;
const REMOTE_IN_LOCATION = /\b(?:remote|anywhere|worldwide|home[- ]?office|t[ée]l[ée]travail|wfh)\b/i;

// Strong statements only: "remote work options" on an office job must not count.
const REMOTE_DESCRIPTION = new RegExp(
  [
    String.raw`\b(?:fully|100\s?%|completely|entirely|permanently)[- ]remote\b`,
    String.raw`\bremote[- ](?:first|only)\b`,
    String.raw`\bwork from anywhere\b`,
    String.raw`\bthis (?:is a|role is|position is) (?:fully )?remote\b`,
    String.raw`\b(?:fully )?remote (?:role|position|job)\b`,
    String.raw`\b100\s?%\s?(?:home ?office|homeoffice|remote|t[ée]l[ée]travail)\b`,
    String.raw`\bvollständig remote\b`,
    String.raw`\bt[ée]l[ée]travail (?:complet|total|à 100)`,
  ].join("|"),
  "i",
);

const HYBRID = /\bhybri(?:d|de)\b|\b\d\s*(?:-\s*\d\s*)?(?:days?|tage?|jours?)\s*(?:per week|pro woche|par semaine)?\s*(?:in|im|au|at)\s*(?:the\s*|our\s*)?(?:office|büro|bureau)\b|\bteilweise (?:im )?home ?office\b/i;
const ONSITE = /\bon[- ]?site\b|\bin[- ]office\b|\bvor ort\b|\bpr[ée]sentiel\b|\bno remote\b|\bkein(?:e)? home ?office\b/i;

// Phrases inside descriptions that say where remote candidates must live.
const SCOPE_PHRASES: RegExp[] = [
  /\b(?:must|need to|needs to|required to|should)\s+(?:be\s+)?(?:based|located|living|reside|residing)\s+(?:in|within)\s+([^.;:\n]{2,80})/i,
  /\b(?:open|available)\s+(?:only\s+)?to\s+(?:candidates|applicants|people|residents)\s+(?:in|from|based in|located in|living in)\s+([^.;:\n]{2,80})/i,
  /\b(?:only|exclusively)\s+(?:hiring|accepting (?:applications|candidates))\s+(?:in|from)\s+([^.;:\n]{2,80})/i,
  /\b(?:remote|work from anywhere|anywhere)\s+(?:within|in|across|from)\s+(?:the\s+)?([^.;:\n]{2,60})/i,
  /\b((?:US|USA|EU|UK|Europe|EMEA|LATAM|APAC|Canada)[- ]only)\b/,
  /\blocations?\s*:\s*([^.;\n]{2,60})/i,
  // Worldwide only when it is about who can work from where, not "customers worldwide".
  /\b(work from anywhere|anywhere in the world)\b(?!\s+(?:in|within|across)\b)/i,
  /\b((?:remote|hiring|hire|open|available)\s+(?:worldwide|globally|anywhere))\b/i,
  /\b((?:candidates|applicants|people|talent)\s+(?:from\s+)?(?:anywhere|worldwide|around the world|all over the world))\b/i,
];

// Working hours ("10 AM - 6 PM EST", "UTC-1 to UTC+3") are a weaker signal than a place.
const TIMEZONE_PHRASE =
  /\b((?:UTC|GMT|CET|EST|PST)\s*[+\-−–]?\s*\d{0,2}(?:\s*(?:to|-|–)\s*(?:UTC|GMT)?\s*[+\-−–]?\s*\d{1,2})?(?:\s*(?:\+\/-|±)\s*\d{1,2}\s*h(?:ours?)?)?)/;

function scopeFromDescription(sentences: string[]): { scope: RemoteScope; sentence: string; placeBased: boolean } | null {
  for (const sentence of sentences) {
    for (const pattern of SCOPE_PHRASES) {
      const m = pattern.exec(sentence);
      if (!m) continue;
      const scope = parseRemoteScope(m[1] || m[0]);
      if (!scopeIsEmpty(scope)) return { scope, sentence, placeBased: true };
    }
  }
  for (const sentence of sentences) {
    const m = TIMEZONE_PHRASE.exec(sentence);
    if (!m) continue;
    const scope = parseRemoteScope(m[1]);
    if (!scopeIsEmpty(scope)) return { scope, sentence, placeBased: false };
  }
  return null;
}

export function homeFromPreferences(prefs: { homeCountry: string; homeCity: string }): HomeLocation {
  const country = findCountry(prefs.homeCountry) ?? (prefs.homeCity ? findCountry(prefs.homeCity) : null);
  return { countryCode: country?.code ?? null, countryText: prefs.homeCountry, city: prefs.homeCity };
}

type WorkModeResult = Omit<Classification, "visaSponsorship">;

export function classifyWorkMode(offer: ClassifiableOffer, home: HomeLocation): WorkModeResult {
  const evidence: Evidence[] = [];
  const sentences = splitSentences(offer.description);

  // 1. Remote or not: API flag > location > title > description.
  let remote: boolean | null = null;
  if (offer.remoteHint !== null) {
    remote = offer.remoteHint;
    const sourceNote = REMOTE_ONLY_SOURCES[offer.source];
    evidence.push({
      field: "workMode",
      label: remote ? "remote" : "not remote",
      method: "api_flag",
      text: sourceNote && remote ? sourceNote : `The source marks this job as ${remote ? "remote" : "not remote"}`,
      confidence: "high",
    });
  } else if (REMOTE_IN_LOCATION.test(offer.location)) {
    remote = true;
    evidence.push({ field: "workMode", label: "remote", method: "location", text: offer.location, confidence: "high" });
  } else if (REMOTE_WORD.test(offer.title)) {
    remote = true;
    evidence.push({ field: "workMode", label: "remote", method: "title", text: offer.title, confidence: "high" });
  } else {
    const hit = findSentence(sentences, REMOTE_DESCRIPTION);
    if (hit) {
      remote = true;
      evidence.push({ field: "workMode", label: "remote", method: "description", text: trimEvidence(hit.sentence), confidence: "medium" });
    }
  }

  // 2. Arrangement for non-remote jobs.
  let arrangement: Arrangement = remote ? "remote" : "unknown";
  if (!remote) {
    const hybrid = findSentence([offer.title, offer.location, ...sentences], HYBRID);
    const onsite = hybrid ? null : findSentence([offer.title, offer.location, ...sentences], ONSITE);
    if (hybrid) {
      arrangement = "hybrid";
      evidence.push({ field: "arrangement", label: "hybrid", method: "description", text: trimEvidence(hybrid.sentence), confidence: "medium" });
    } else if (onsite) {
      arrangement = "onsite";
      evidence.push({ field: "arrangement", label: "on-site", method: "description", text: trimEvidence(onsite.sentence), confidence: "medium" });
    } else if (remote === false) {
      arrangement = "onsite";
    }
  }

  if (remote) return classifyRemote(offer, home, sentences, evidence);

  // 3. On-site / hybrid: where is it?
  let country = findCountry(offer.location);
  let countryMethod: Evidence["method"] = "location";
  let countryText = offer.location;
  if (!country && SOURCE_DEFAULT_COUNTRY[offer.source]) {
    const code = SOURCE_DEFAULT_COUNTRY[offer.source];
    country = { code, matched: code, kind: "country" };
    countryMethod = "source_default";
    countryText = `No location given; ${offer.source} mostly lists jobs in ${countryName(code)}`;
  }
  if (country) {
    evidence.push({
      field: "country",
      label: countryName(country.code)!,
      method: countryMethod,
      text: countryText,
      confidence: countryMethod === "source_default" ? "low" : country.kind === "country" ? "high" : "medium",
    });
  }

  let workMode: WorkMode = "unknown";
  if (!country) {
    evidence.push({ field: "workMode", label: "unknown", method: "location", text: offer.location || "No location given", confidence: "low" });
  } else if (!home.countryCode) {
    evidence.push({
      field: "workMode",
      label: "unknown",
      method: "preferences",
      text: home.countryText
        ? `Home country "${home.countryText}" is not recognized; local vs relocation can't be decided`
        : "Set your home country on the Profile page to tell local jobs from relocation",
      confidence: "low",
    });
  } else {
    workMode = country.code === home.countryCode ? "local" : "relocation";
    evidence.push({
      field: "workMode",
      label: workMode,
      method: "preferences",
      text:
        workMode === "local"
          ? `In your home country (${countryName(home.countryCode)})`
          : `In ${countryName(country.code)}; your home country is ${countryName(home.countryCode)}`,
      confidence: countryMethod === "source_default" ? "low" : "high",
    });
  }

  return {
    workMode,
    arrangement,
    country: country?.code ?? null,
    remoteScope: null,
    remoteRegions: null,
    remoteEligible: null,
    evidence,
  };
}

function classifyRemote(
  offer: ClassifiableOffer,
  home: HomeLocation,
  sentences: string[],
  evidence: Evidence[],
): WorkModeResult {
  // Location field first ("Europe, UTC-1 to UTC+3", "USA", "Worldwide"), then the description.
  let scope = parseRemoteScope(offer.location);
  let scopeEvidence: Evidence | null = null;
  if (!scopeIsEmpty(scope)) {
    scopeEvidence = { field: "remoteScope", label: describeScope(scope), method: "location", text: offer.location, confidence: "high" };
  }
  let fromDescription = scopeFromDescription(sentences);
  // Working hours in the text don't narrow an explicit "Worldwide" location.
  if (fromDescription && scope.worldwide && !fromDescription.placeBased) fromDescription = null;
  if (fromDescription) {
    // A worldwide location plus "must be based in the US" in the text: the restriction wins.
    if (scope.worldwide && !fromDescription.scope.worldwide) scope = { ...emptyScope(), ...fromDescription.scope };
    else scope = mergeScopes(scope, fromDescription.scope);
    scopeEvidence = {
      field: "remoteScope",
      label: describeScope(scope),
      method: scopeEvidence ? "location" : "description",
      text: trimEvidence(scopeEvidence ? `${offer.location} · ${fromDescription.sentence}` : fromDescription.sentence),
      confidence: "medium",
    };
  }

  const scopeKind = scope.worldwide ? "worldwide" : scopeIsEmpty(scope) ? "unknown" : "restricted";
  if (scopeEvidence) evidence.push(scopeEvidence);
  else evidence.push({ field: "remoteScope", label: "unknown", method: "location", text: offer.location || "No location given", confidence: "low" });

  const { eligible, why } = remoteEligibility(scope, home.countryCode);
  evidence.push({
    field: "eligibility",
    label: eligible,
    method: "preferences",
    text: why,
    confidence: eligible === "unknown" ? "low" : scopeEvidence?.confidence ?? "low",
  });

  // A remote job restricted to exactly one country belongs to that country for filtering.
  const singleCountry = !scope.worldwide && scope.regions.length === 0 && scope.countries.length === 1 ? scope.countries[0] : null;
  return {
    workMode: "remote",
    arrangement: "remote",
    country: singleCountry,
    remoteScope: scopeKind,
    remoteRegions: scopeKind === "unknown" ? null : describeScope(scope),
    remoteEligible: eligible,
    evidence,
  };
}
