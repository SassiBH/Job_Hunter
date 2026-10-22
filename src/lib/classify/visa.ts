import { splitSentences, trimEvidence } from "./sentences";
import type { ClassifiableOffer, Evidence, TriState } from "./types";

// Rule-based visa detection. Negative statements are checked first in each
// sentence, so "we cannot offer visa sponsorship" is never read as a yes.

const NEGATIVE: RegExp[] = [
  // English
  /\b(?:no|not|unable to|cannot|can ?not|can't|won't|will not|do not|don't|does not|doesn't|are not able to|is not able to)\s+(?:currently\s+)?(?:provide|offer|support|sponsor|able to sponsor)?\s*(?:any\s+)?(?:visa|work permit|immigration)?\s*sponsor(?:ship|s|ing)?\b/i,
  /\b(?:visa|work permit|immigration)\s+sponsorship\s+(?:is\s+)?(?:not|unavailable|not available|cannot be)\b/i,
  /\bwithout (?:the need for |requiring )?(?:visa |work permit )?sponsorship\b/i,
  /\b(?:must|need to|should|are required to)\s+(?:already\s+)?(?:have|hold|possess|be eligible for|be authori[sz]ed)\s+(?:a\s+|the\s+|an\s+)?(?:valid\s+|existing\s+|current\s+)?(?:legal\s+)?(?:right to work|work(?:ing)? (?:permit|authori[sz]ation|visa)|eu work permit|permission to work)/i,
  /\b(?:must be|need to be)\s+(?:legally\s+)?(?:authori[sz]ed|eligible|entitled|permitted)\s+to\s+work\s+in\b/i,
  /\b(?:valid\s+)?(?:right to work|work(?:ing)? permit|work authori[sz]ation)\s+(?:in [\w ]+\s+)?(?:is\s+)?(?:required|mandatory|a must|necessary)\b/i,
  /\b(?:eu|eea|us|uk) (?:citizenship|citizens? only|passport) (?:is )?(?:required|only|needed)\b/i,
  /\bonly (?:eu|eea|us|uk) citizens\b/i,
  /\bno (?:visa|relocation) (?:support|assistance|sponsorship)\b/i,
  // German
  /\b(?:keine|kein)\s+(?:visa|visum|visums?unterstützung|arbeitserlaubnis-?unterstützung|sponsoring)\b/i,
  /\b(?:gültige\s+)?arbeitserlaubnis\s+(?:für (?:deutschland|die eu)\s+)?(?:ist\s+)?(?:erforderlich|voraussetzung|notwendig|zwingend)\b/i,
  /\b(?:voraussetzung|erforderlich)(?:\s+ist)?:?\s+(?:eine\s+)?(?:gültige\s+)?arbeitserlaubnis\b/i,
  // French
  /\b(?:pas de|aucun)\s+(?:parrainage|sponsoring|visa)\b/i,
  /\bautorisation de travail\s+(?:valide\s+)?(?:est\s+)?(?:requise|obligatoire|exigée)\b/i,
];

const POSITIVE_STRONG: RegExp[] = [
  /\bvisa (?:sponsorship|support|assistance|help)\b(?!\s+(?:is\s+)?(?:not|unavailable))/i,
  /\b(?:we|company)\s+(?:can|will|do|does|are able to|offer to|happily)\s+(?:also\s+)?sponsor\b/i,
  /\bsponsor(?:ship)?\s+(?:of\s+)?(?:your|a|the|work)\s+(?:visa|work permit|blue card)\b/i,
  /\b(?:help|support|assist)(?:ance)?\s+(?:you\s+)?(?:with|in)\s+(?:your\s+|the\s+)?(?:visa|work permit|blue card|immigration)\b/i,
  /\b(?:eu )?blue card\b/i,
  /\bwork permit (?:support|assistance|sponsorship)\b/i,
  // German
  /\b(?:visa|visum)(?:s)?[- ]?(?:unterstützung|sponsoring|beantragung)\b/i,
  /\bunterstützung\s+(?:bei|beim)\s+(?:der\s+|dem\s+)?(?:visum|visa|arbeitserlaubnis|aufenthaltstitel|aufenthaltsgenehmigung)/i,
  // French
  /\b(?:parrainage|sponsoring) (?:de |du )?visa\b/i,
  /\b(?:aide|accompagnement|soutien) (?:pour |à |au |dans )?(?:l'obtention (?:du|de) )?(?:votre )?(?:visa|permis de travail|titre de séjour)\b/i,
];

// Relocation help suggests sponsorship but doesn't guarantee it.
const POSITIVE_WEAK: RegExp[] = [
  /\brelocation (?:package|support|assistance|bonus|budget|allowance|help)\b/i,
  /\b(?:help|support|assist)(?:ance)?\s+(?:you\s+)?(?:with|in)\s+(?:your\s+)?relocat(?:ion|ing)\b/i,
  /\b(?:we|company)\s+(?:will\s+|can\s+)?(?:pay|cover)\s+(?:for\s+)?(?:your\s+)?relocation\b/i,
  /\bumzugs?(?:unterstützung|hilfe|kosten(?:übernahme|zuschuss)?|pauschale)\b|\brelocation[- ]?(?:paket|unterstützung)\b/i,
  /\b(?:aide|prime|package) (?:à la |de )?(?:relocation|relocalisation|déménagement)\b/i,
];

// Any of these words means the text talks about the topic; an unresolved
// description that mentions it shows the sentence so you can judge.
export const VISA_TOPIC = /\bvisa|visum|sponsor|work permit|work authori[sz]ation|right to work|relocat|blue card|arbeitserlaubnis|aufenthalt|titre de séjour|permis de travail|immigration\b/i;

export interface VisaRuleResult {
  label: TriState;
  evidence: Evidence[];
  /** Rules couldn't decide, but the text mentions the topic. */
  ambiguous: boolean;
  /** Sentences that mention the topic. */
  mentions: string[];
}

// A negation earlier in the same clause flips a positive phrase:
// "we do not provide visa assistance", "we are not currently providing visa sponsorship".
const NEGATION_BEFORE = /\b(?:no|not|never|cannot|can ?not|can't|unable|won't|don't|doesn't|do not|does not|without|nor|kein\w*|nicht|pas|aucun\w*|sans)\b[^.;,!?]{0,40}$/i;

interface Hit {
  sentence: string;
  negated: boolean;
}

function hits(sentences: string[], patterns: RegExp[]): Hit[] {
  const out: Hit[] = [];
  for (const sentence of sentences) {
    for (const pattern of patterns) {
      const m = pattern.exec(sentence);
      if (m) {
        out.push({ sentence, negated: NEGATION_BEFORE.test(sentence.slice(0, m.index)) });
        break;
      }
    }
  }
  return out;
}

export function classifyVisaRules(offer: ClassifiableOffer, sourceName: string): VisaRuleResult {
  const sentences = splitSentences(offer.description);
  const mentions = sentences.filter((s) => VISA_TOPIC.test(s));
  const strongHits = hits(sentences, POSITIVE_STRONG);
  const weakHits = hits(sentences, POSITIVE_WEAK);
  // Negative patterns contain their own negation, so their `negated` flag is irrelevant.
  const negative = hits(sentences, NEGATIVE)[0]?.sentence ?? strongHits.find((h) => h.negated)?.sentence ?? null;
  const strong = strongHits.find((h) => !h.negated) ?? null;
  const weak = weakHits.find((h) => !h.negated) ?? null;
  const evidence: Evidence[] = [];

  if (negative && strong) {
    // A clear yes and a clear no ("we sponsor visas to Germany; elsewhere you need a permit"): show both.
    for (const sentence of [strong.sentence, negative]) {
      evidence.push({ field: "visa", label: "unknown", method: "description", text: trimEvidence(sentence), confidence: "low" });
    }
    return { label: "unknown", evidence, ambiguous: true, mentions };
  }
  if (negative) {
    evidence.push({ field: "visa", label: "no", method: "description", text: trimEvidence(negative), confidence: "high" });
    return { label: "no", evidence, ambiguous: false, mentions };
  }

  if (offer.visaHint === true) {
    evidence.push({
      field: "visa",
      label: "yes",
      method: "api_flag",
      text: `Listed in ${sourceName}'s visa-sponsorship feed`,
      confidence: strong ? "high" : "medium",
    });
    if (strong) evidence.push({ field: "visa", label: "yes", method: "description", text: trimEvidence(strong.sentence), confidence: "high" });
    return { label: "yes", evidence, ambiguous: false, mentions };
  }

  if (strong) {
    evidence.push({ field: "visa", label: "yes", method: "description", text: trimEvidence(strong.sentence), confidence: "high" });
    return { label: "yes", evidence, ambiguous: false, mentions };
  }

  if (weak) {
    // Relocation help alone: likely, but not stated.
    evidence.push({ field: "visa", label: "unknown", method: "description", text: trimEvidence(weak.sentence), confidence: "low" });
    return { label: "unknown", evidence, ambiguous: true, mentions };
  }

  if (mentions.length > 0) {
    evidence.push({ field: "visa", label: "unknown", method: "description", text: trimEvidence(mentions[0]), confidence: "low" });
  }
  return { label: "unknown", evidence, ambiguous: mentions.length > 0, mentions };
}
