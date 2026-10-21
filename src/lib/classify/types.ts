export type WorkMode = "local" | "remote" | "relocation" | "unknown";
export type Arrangement = "remote" | "hybrid" | "onsite" | "unknown";
export type RemoteScopeKind = "worldwide" | "restricted" | "unknown";
export type TriState = "yes" | "no" | "unknown";

export type EvidenceField = "workMode" | "arrangement" | "country" | "remoteScope" | "eligibility" | "visa";
export type EvidenceMethod = "api_flag" | "location" | "title" | "description" | "source_default" | "preferences" | "claude";
export type Confidence = "high" | "medium" | "low";

/** Why a label was assigned; `text` is the sentence or field value that justified it. */
export interface Evidence {
  field: EvidenceField;
  label: string;
  method: EvidenceMethod;
  text: string;
  confidence: Confidence;
}

export interface Classification {
  workMode: WorkMode;
  arrangement: Arrangement;
  country: string | null;
  remoteScope: RemoteScopeKind | null;
  remoteRegions: string | null;
  remoteEligible: TriState | null;
  visaSponsorship: TriState;
  evidence: Evidence[];
}

/** The offer fields classification reads. */
export interface ClassifiableOffer {
  source: string;
  title: string;
  location: string;
  description: string;
  remoteHint: boolean | null;
  visaHint: boolean | null;
}

export interface HomeLocation {
  countryCode: string | null;
  countryText: string;
  city: string;
}
