import { stripDiacritics } from "@/lib/search/normalize";

// Small gazetteer for classifying job locations. Not exhaustive: it covers the
// countries and cities that show up in the supported job sources. Add rows as
// needed; unknown places simply classify as "unknown".

export type Region =
  | "europe" | "eu" | "eea" | "dach" | "nordics" | "benelux"
  | "mena" | "middle-east" | "africa" | "emea"
  | "north-america" | "latam" | "americas"
  | "apac" | "asia" | "oceania";

export interface Country {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  aliases: string[];
  regions: Region[];
  /** Standard-time UTC offset range in hours. */
  utc: [number, number];
}

// code | name | aliases (comma-separated) | regions | utc offset (min..max)
const COUNTRY_ROWS = `
AT|Austria|Österreich,Autriche|europe,eu,eea,dach,emea|1
BE|Belgium|Belgique,België,Belgien|europe,eu,eea,benelux,emea|1
BG|Bulgaria|Bulgarien|europe,eu,eea,emea|2
HR|Croatia|Hrvatska,Kroatien|europe,eu,eea,emea|1
CY|Cyprus|Zypern|europe,eu,eea,emea|2
CZ|Czechia|Czech Republic,Tschechien,Česko|europe,eu,eea,emea|1
DK|Denmark|Danmark,Dänemark|europe,eu,eea,nordics,emea|1
EE|Estonia|Eesti,Estland|europe,eu,eea,emea|2
FI|Finland|Suomi,Finnland|europe,eu,eea,nordics,emea|2
FR|France|Frankreich|europe,eu,eea,emea|1
DE|Germany|Deutschland,Allemagne,Alemania|europe,eu,eea,dach,emea|1
GR|Greece|Griechenland,Hellas|europe,eu,eea,emea|2
HU|Hungary|Magyarország,Ungarn|europe,eu,eea,emea|1
IE|Ireland|Éire,Irland|europe,eu,eea,emea|0
IT|Italy|Italia,Italien,Italie|europe,eu,eea,emea|1
LV|Latvia|Latvija,Lettland|europe,eu,eea,emea|2
LT|Lithuania|Lietuva,Litauen|europe,eu,eea,emea|2
LU|Luxembourg|Luxemburg|europe,eu,eea,benelux,emea|1
MT|Malta||europe,eu,eea,emea|1
NL|Netherlands|The Netherlands,Nederland,Holland,Niederlande,Pays-Bas|europe,eu,eea,benelux,emea|1
PL|Poland|Polska,Polen,Pologne|europe,eu,eea,emea|1
PT|Portugal||europe,eu,eea,emea|0
RO|Romania|România,Rumänien,Roumanie|europe,eu,eea,emea|2
SK|Slovakia|Slovensko,Slowakei|europe,eu,eea,emea|1
SI|Slovenia|Slovenija,Slowenien|europe,eu,eea,emea|1
ES|Spain|España,Spanien,Espagne|europe,eu,eea,emea|1
SE|Sweden|Sverige,Schweden,Suède|europe,eu,eea,nordics,emea|1
NO|Norway|Norge,Norwegen,Norvège|europe,eea,nordics,emea|1
IS|Iceland||europe,eea,nordics,emea|0
CH|Switzerland|Schweiz,Suisse,Svizzera|europe,dach,emea|1
GB|United Kingdom|UK,U.K.,Great Britain,Britain,England,Scotland,Wales,Northern Ireland,Vereinigtes Königreich,Royaume-Uni|europe,emea|0
UA|Ukraine|Україна|europe,emea|2
RS|Serbia|Srbija,Serbien|europe,emea|1
BA|Bosnia and Herzegovina|Bosnia|europe,emea|1
AL|Albania|Shqipëria|europe,emea|1
MK|North Macedonia|Macedonia|europe,emea|1
ME|Montenegro||europe,emea|1
MD|Moldova||europe,emea|2
TR|Turkey|Türkiye,Turkiye,Türkei|europe,mena,middle-east,emea|3
TN|Tunisia|Tunisie,Tunesien,تونس|mena,africa,emea|1
MA|Morocco|Maroc,Marokko,المغرب|mena,africa,emea|0..1
DZ|Algeria|Algérie,Algerien,الجزائر|mena,africa,emea|1
EG|Egypt|Égypte,Egypte,Ägypten,مصر|mena,africa,middle-east,emea|2
LY|Libya|Libye,ليبيا|mena,africa,emea|2
AE|United Arab Emirates|UAE,U.A.E.,Emirates,VAE,الإمارات|mena,middle-east,emea|4
SA|Saudi Arabia|KSA,Saudi,Arabie saoudite,السعودية|mena,middle-east,emea|3
QA|Qatar|Katar,قطر|mena,middle-east,emea|3
KW|Kuwait|الكويت|mena,middle-east,emea|3
BH|Bahrain|البحرين|mena,middle-east,emea|3
OM|Oman|عمان|mena,middle-east,emea|4
JO|Jordan|Jordanie,الأردن|mena,middle-east,emea|3
LB|Lebanon|Liban,لبنان|mena,middle-east,emea|2
IL|Israel|ישראל|mena,middle-east,emea|2
IQ|Iraq|العراق|mena,middle-east,emea|3
NG|Nigeria||africa,emea|1
KE|Kenya||africa,emea|3
ZA|South Africa||africa,emea|2
GH|Ghana||africa,emea|0
SN|Senegal|Sénégal|africa,emea|0
CI|Côte d'Ivoire|Ivory Coast,Cote d'Ivoire|africa,emea|0
CM|Cameroon|Cameroun|africa,emea|1
ET|Ethiopia||africa,emea|3
RW|Rwanda||africa,emea|2
UG|Uganda||africa,emea|3
TZ|Tanzania||africa,emea|3
US|United States|USA,U.S.A.,U.S.,United States of America,Vereinigte Staaten,États-Unis|north-america,americas|-10..-5
CA|Canada|Kanada|north-america,americas|-8..-3.5
MX|Mexico|México,Mexiko|latam,americas|-8..-5
BR|Brazil|Brasil,Brasilien,Brésil|latam,americas|-5..-2
AR|Argentina|Argentinien|latam,americas|-3
CL|Chile||latam,americas|-4
CO|Colombia|Kolumbien|latam,americas|-5
PE|Peru|Perú|latam,americas|-5
UY|Uruguay||latam,americas|-3
EC|Ecuador||latam,americas|-5
CR|Costa Rica||latam,americas|-6
GT|Guatemala||latam,americas|-6
PA|Panama|Panamá|latam,americas|-5
DO|Dominican Republic||latam,americas|-4
IN|India|Indien,Inde|apac,asia|5.5
PK|Pakistan||apac,asia|5
BD|Bangladesh||apac,asia|6
LK|Sri Lanka||apac,asia|5.5
CN|China|中国|apac,asia|8
JP|Japan|日本|apac,asia|9
KR|South Korea|Korea,Republic of Korea|apac,asia|9
SG|Singapore|Singapur|apac,asia|8
MY|Malaysia||apac,asia|8
ID|Indonesia||apac,asia|7..9
PH|Philippines||apac,asia|8
VN|Vietnam|Viet Nam|apac,asia|7
TH|Thailand||apac,asia|7
TW|Taiwan||apac,asia|8
HK|Hong Kong||apac,asia|8
AU|Australia|Australien|apac,oceania|8..10
NZ|New Zealand|Neuseeland|apac,oceania|12
`;

// city -> country code. Major cities plus the German cities common on Arbeitnow.
const CITY_ROWS = `
DE: Berlin, Hamburg, München, Munich, Köln, Cologne, Frankfurt, Frankfurt am Main, Stuttgart, Düsseldorf, Dortmund, Essen, Leipzig, Bremen, Dresden, Hannover, Hanover, Nürnberg, Nuremberg, Duisburg, Bochum, Wuppertal, Bielefeld, Bonn, Münster, Mannheim, Karlsruhe, Augsburg, Wiesbaden, Mönchengladbach, Gelsenkirchen, Aachen, Braunschweig, Kiel, Chemnitz, Halle, Magdeburg, Freiburg, Krefeld, Mainz, Lübeck, Erfurt, Oberhausen, Rostock, Kassel, Hagen, Potsdam, Saarbrücken, Hamm, Ludwigshafen, Oldenburg, Osnabrück, Leverkusen, Heidelberg, Darmstadt, Solingen, Regensburg, Herne, Paderborn, Neuss, Ingolstadt, Offenbach, Fürth, Würzburg, Ulm, Heilbronn, Pforzheim, Wolfsburg, Göttingen, Bottrop, Reutlingen, Koblenz, Bremerhaven, Erlangen, Bergisch Gladbach, Trier, Jena, Moers, Siegen, Hildesheim, Cottbus, Salzgitter, Gütersloh, Eschborn, Walldorf, Garching, Unterföhring, Böblingen, Sindelfingen
AT: Wien, Vienna, Graz, Linz, Salzburg, Innsbruck
CH: Zürich, Zurich, Genf, Geneva, Genève, Basel, Bern, Lausanne, Zug, Lugano
NL: Amsterdam, Rotterdam, Den Haag, The Hague, Utrecht, Eindhoven, Groningen, Delft, Leiden
BE: Brussels, Bruxelles, Brussel, Antwerp, Antwerpen, Ghent, Gent, Leuven, Liège
LU: Luxembourg City
FR: Paris, Lyon, Marseille, Toulouse, Nice, Nantes, Strasbourg, Montpellier, Bordeaux, Lille, Rennes, Grenoble, Sophia Antipolis
ES: Madrid, Barcelona, Valencia, Seville, Sevilla, Málaga, Malaga, Bilbao
PT: Lisbon, Lisboa, Porto, Braga
IT: Rome, Roma, Milan, Milano, Turin, Torino, Bologna, Florence, Firenze, Naples, Napoli
IE: Dublin, Cork, Galway, Limerick
GB: London, Manchester, Birmingham, Edinburgh, Glasgow, Bristol, Leeds, Liverpool, Cambridge, Oxford, Belfast, Cardiff, Reading, Newcastle
DK: Copenhagen, København, Aarhus
SE: Stockholm, Gothenburg, Göteborg, Malmö, Malmo, Uppsala
NO: Oslo, Bergen, Trondheim
FI: Helsinki, Espoo, Tampere
PL: Warsaw, Warszawa, Kraków, Krakow, Wrocław, Wroclaw, Gdańsk, Gdansk, Poznań, Poznan, Łódź, Lodz
CZ: Prague, Praha, Brno
HU: Budapest
RO: Bucharest, București, Cluj-Napoca, Cluj, Iasi, Iași, Timișoara, Timisoara
BG: Sofia
GR: Athens, Athína, Thessaloniki
EE: Tallinn, Tartu
LV: Riga
LT: Vilnius, Kaunas
HR: Zagreb, Split
SI: Ljubljana
SK: Bratislava
RS: Belgrade, Beograd, Novi Sad
UA: Kyiv, Kiev, Lviv, Kharkiv, Odesa
TR: Istanbul, İstanbul, Ankara, Izmir, İzmir
CY: Limassol, Nicosia
MT: Valletta, Sliema
TN: Tunis, Sfax, Sousse, Ariana, Monastir, Bizerte, Nabeul, La Marsa, Ben Arous
MA: Casablanca, Rabat, Marrakech, Marrakesh, Tangier, Tanger, Fes, Fès, Agadir
DZ: Algiers, Alger, Oran, Constantine
EG: Cairo, Le Caire, Alexandria, Giza
AE: Dubai, Abu Dhabi, Sharjah
SA: Riyadh, Jeddah, Dammam
QA: Doha
KW: Kuwait City
BH: Manama
OM: Muscat
JO: Amman
LB: Beirut
IL: Tel Aviv, Jerusalem, Haifa
NG: Lagos, Abuja
KE: Nairobi
ZA: Cape Town, Johannesburg, Durban, Pretoria
GH: Accra
US: New York, NYC, San Francisco, Los Angeles, Seattle, Boston, Chicago, Austin, Denver, Atlanta, Miami, Washington DC, Washington, D.C., Philadelphia, San Diego, San Jose, Palo Alto, Mountain View, Menlo Park, Houston, Dallas, Portland, Phoenix, Salt Lake City, Pittsburgh, Minneapolis, Detroit, Nashville, Raleigh
CA: Toronto, Vancouver, Montreal, Montréal, Ottawa, Calgary, Edmonton, Waterloo, Quebec City
MX: Mexico City, Ciudad de México, Guadalajara, Monterrey
BR: São Paulo, Sao Paulo, Rio de Janeiro, Belo Horizonte, Curitiba, Florianópolis, Porto Alegre
AR: Buenos Aires, Córdoba
CL: Santiago
CO: Bogotá, Bogota, Medellín, Medellin
PE: Lima
UY: Montevideo
IN: Bangalore, Bengaluru, Mumbai, Delhi, New Delhi, Hyderabad, Chennai, Pune, Kolkata, Gurgaon, Gurugram, Noida, Ahmedabad
PK: Karachi, Lahore, Islamabad
SG: Singapore City
JP: Tokyo, Osaka, Kyoto
KR: Seoul, Busan
CN: Beijing, Shanghai, Shenzhen, Guangzhou, Hangzhou
HK: Kowloon
TW: Taipei
VN: Ho Chi Minh City, Hanoi
TH: Bangkok
MY: Kuala Lumpur
ID: Jakarta, Bali
PH: Manila, Cebu
AU: Sydney, Melbourne, Brisbane, Perth, Adelaide, Canberra
NZ: Auckland, Wellington, Christchurch
`;

// US state names and codes, so "Austin, TX" or "Texas" resolves to the US.
const US_STATES =
  "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,West Virginia,Wisconsin,Wyoming";
const US_STATE_CODES =
  "AL,AK,AZ,AR,CA,CO,CT,DE,FL,HI,ID,IL,IN,IA,KS,KY,LA,ME,MD,MA,MI,MN,MS,MO,MT,NE,NV,NH,NJ,NM,NY,NC,ND,OH,OK,OR,PA,RI,SC,SD,TN,TX,UT,VT,VA,WA,WV,WI,WY,DC";

function parseRange(s: string): [number, number] {
  const [a, b] = s.split("..").map(Number);
  return [a, b ?? a];
}

export const COUNTRIES: Country[] = COUNTRY_ROWS.trim()
  .split("\n")
  .map((line) => {
    const [code, name, aliases, regions, utc] = line.split("|");
    return {
      code,
      name,
      aliases: aliases ? aliases.split(",") : [],
      regions: regions.split(",") as Region[],
      utc: parseRange(utc),
    };
  });

export const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export function countryName(code: string | null | undefined): string | null {
  return code ? (COUNTRY_BY_CODE.get(code)?.name ?? code) : null;
}

/** Lowercase, no diacritics, punctuation to spaces; used for all matching. */
export function fold(text: string): string {
  return stripDiacritics(text.toLowerCase())
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

interface Term {
  folded: string;
  code: string;
  kind: "country" | "city" | "state";
}

// Abbreviations that are also common words or that need their exact case.
const CASE_SENSITIVE = new Set(["US", "U.S.", "USA", "U.S.A.", "UK", "U.K.", "UAE", "U.A.E.", "KSA", "VAE"]);

function buildTerms(): { terms: Term[]; caseSensitive: { pattern: RegExp; code: string }[] } {
  const terms: Term[] = [];
  const caseSensitive: { pattern: RegExp; code: string }[] = [];
  for (const c of COUNTRIES) {
    for (const name of [c.name, ...c.aliases]) {
      if (CASE_SENSITIVE.has(name)) {
        const escaped = name.replace(/\./g, "\\.");
        caseSensitive.push({ pattern: new RegExp(`(?<![A-Za-z])${escaped}(?![A-Za-z])`), code: c.code });
      } else {
        terms.push({ folded: fold(name), code: c.code, kind: "country" });
      }
    }
  }
  for (const line of CITY_ROWS.trim().split("\n")) {
    const [code, cities] = line.split(":");
    for (const city of cities.split(",")) terms.push({ folded: fold(city), code: code.trim(), kind: "city" });
  }
  for (const state of US_STATES.split(",")) terms.push({ folded: fold(state), code: "US", kind: "state" });
  // Longest first, so "new south wales" wins over "wales" and "new york" over "york".
  terms.sort((a, b) => b.folded.length - a.folded.length);
  return { terms, caseSensitive };
}

const { terms: TERMS, caseSensitive: CASE_TERMS } = buildTerms();
const STATE_CODE_PATTERN = new RegExp(`,\\s*(?:${US_STATE_CODES.split(",").join("|")})\\b`);

export interface PlaceMatch {
  code: string;
  matched: string;
  kind: Term["kind"];
}

/** Every country mentioned in a short location-like string, in order of appearance. */
export function findCountries(text: string): PlaceMatch[] {
  const matches: { index: number; match: PlaceMatch }[] = [];
  let folded = ` ${fold(text)} `;
  for (const term of TERMS) {
    const needle = ` ${term.folded} `;
    let index = folded.indexOf(needle);
    while (index !== -1) {
      matches.push({ index, match: { code: term.code, matched: term.folded, kind: term.kind } });
      // Blank out the match so shorter terms inside it don't match again.
      folded = folded.slice(0, index + 1) + " ".repeat(term.folded.length) + folded.slice(index + 1 + term.folded.length);
      index = folded.indexOf(needle);
    }
  }
  for (const { pattern, code } of CASE_TERMS) {
    const m = pattern.exec(text);
    if (m) matches.push({ index: m.index, match: { code, matched: m[0], kind: "country" } });
  }
  if (STATE_CODE_PATTERN.test(text)) {
    matches.push({ index: text.length, match: { code: "US", matched: "US state code", kind: "state" } });
  }
  matches.sort((a, b) => a.index - b.index);
  // One entry per country, at its first position, with its strongest kind
  // ("United States" beats "Massachusetts" beats a city).
  const strength = { country: 3, state: 2, city: 1 };
  const byCode = new Map<string, PlaceMatch>();
  for (const { match } of matches) {
    const existing = byCode.get(match.code);
    if (!existing) byCode.set(match.code, match);
    else if (strength[match.kind] > strength[existing.kind]) byCode.set(match.code, { ...match });
  }
  return [...byCode.values()];
}

/** The country a location string points to, preferring an explicit country over a city. */
export function findCountry(text: string): PlaceMatch | null {
  const all = findCountries(text);
  return all.find((m) => m.kind === "country") ?? all[0] ?? null;
}

// --- remote scope -----------------------------------------------------------

const REGION_TERMS: [RegExp, Region][] = [
  [/\b(?:european union|eu)\b/, "eu"],
  [/\beea\b/, "eea"],
  [/\beurope(?:an)?\b/, "europe"],
  [/\bdach\b/, "dach"],
  [/\b(?:nordics?|scandinavia(?:n)?)\b/, "nordics"],
  [/\bbenelux\b/, "benelux"],
  [/\bemea\b/, "emea"],
  [/\bmena\b/, "mena"],
  [/\bmiddle east\b/, "middle-east"],
  [/\bafrica(?:n)?\b/, "africa"],
  [/\bnorth america(?:n)?\b/, "north-america"],
  [/\b(?:latam|latin america|south america|central america)\b/, "latam"],
  [/\bamericas\b/, "americas"],
  [/\b(?:apac|asia pacific)\b/, "apac"],
  [/\basia(?:n)?\b/, "asia"],
  [/\boceania\b/, "oceania"],
];

const NAMED_ZONES: Record<string, number> = {
  hst: -10, akst: -9, pst: -8, pdt: -8, pt: -8, mst: -7, mdt: -7, mt: -7,
  cst: -6, cdt: -6, ct: -6, est: -5, edt: -5, et: -5,
  wet: 0, bst: 0, cet: 1, cest: 1, eet: 2, eest: 2, msk: 3,
  sgt: 8, aest: 10, aedt: 10,
};

const WORLDWIDE = /\b(?:worldwide|world wide|anywhere|global(?:ly)?|international|any (?:country|location)|all countries)\b/;

export interface RemoteScope {
  worldwide: boolean;
  countries: string[];
  regions: Region[];
  /** Allowed UTC offset ranges. */
  timezones: [number, number][];
}

export function emptyScope(): RemoteScope {
  return { worldwide: false, countries: [], regions: [], timezones: [] };
}

export function scopeIsEmpty(scope: RemoteScope): boolean {
  return !scope.worldwide && !scope.countries.length && !scope.regions.length && !scope.timezones.length;
}

function parseOffset(sign: string, hours: string, minutes?: string): number {
  const value = Number(hours) + (minutes ? Number(minutes) / 60 : 0);
  return /[-−–]/.test(sign) ? -value : value;
}

/** UTC offset ranges named in text: "UTC-1 to UTC+3", "GMT+2 ± 3 hours", "CET", "US timezones". */
export function parseTimezones(text: string): [number, number][] {
  const lower = stripDiacritics(text.toLowerCase());
  const ranges: [number, number][] = [];

  const offset = /\b(?:utc|gmt)\s*([+\-−–])\s*(\d{1,2})(?::?(\d{2}))?/g;
  const found: { value: number; end: number; start: number }[] = [];
  for (const m of lower.matchAll(offset)) {
    found.push({ value: parseOffset(m[1], m[2], m[3]), start: m.index!, end: m.index! + m[0].length });
  }
  for (const m of lower.matchAll(/\b(utc|gmt)\b(?!\s*[+\-−–]\s*\d)/g)) {
    found.push({ value: 0, start: m.index!, end: m.index! + m[0].length });
  }
  for (const [zone, value] of Object.entries(NAMED_ZONES)) {
    for (const m of lower.matchAll(new RegExp(`\\b${zone}\\b`, "g"))) {
      // "ET"/"PT"/"MT"/"CT" are only zones when written in capitals.
      if (zone.length === 2 && !/\b(?:ET|PT|MT|CT)\b/.test(text.slice(m.index!, m.index! + 2))) continue;
      found.push({ value, start: m.index!, end: m.index! + m[0].length });
    }
  }
  found.sort((a, b) => a.start - b.start);

  const used = new Set<number>();
  for (let i = 0; i < found.length; i++) {
    if (used.has(i)) continue;
    const a = found[i];
    const b = found[i + 1];
    const between = b ? lower.slice(a.end, b.start) : "";
    if (b && /^\s*(?:to|-|–|—|and|bis|à|through)\s*$/.test(between)) {
      ranges.push([Math.min(a.value, b.value), Math.max(a.value, b.value)]);
      used.add(i + 1);
      continue;
    }
    const plusMinus = /^\s*(?:\+\/-|±|\+-|plus or minus)\s*(\d{1,2})\s*(?:h|hours?|hrs?)?/.exec(lower.slice(a.end));
    const spread = plusMinus ? Number(plusMinus[1]) : 1;
    ranges.push([a.value - spread, a.value + spread]);
  }

  // "US timezones", "European time zones"
  for (const m of lower.matchAll(/\b([a-z]+(?: [a-z]+)?)\s+time ?zones?\b/g)) {
    const place = m[1];
    if (/\b(?:us|usa|american|north american)\b/.test(place)) ranges.push([-10, -4]);
    else if (/\beurope(?:an)?\b/.test(place)) ranges.push([-1, 3]);
    else if (/\bcet\b|\bcentral european\b/.test(place)) ranges.push([0, 2]);
  }
  return ranges;
}

/** Parse who can apply to a remote job from a location-like phrase. */
export function parseRemoteScope(text: string): RemoteScope {
  const scope = emptyScope();
  const folded = fold(text);
  if (WORLDWIDE.test(folded)) scope.worldwide = true;
  for (const [pattern, region] of REGION_TERMS) {
    if (pattern.test(folded) && !scope.regions.includes(region)) scope.regions.push(region);
  }
  // "US timezones" names a time range, not a country restriction.
  const withoutZones = text.replace(/\b[\w.]+(?: [\w.]+)?\s+time ?zones?\b/gi, " ");
  for (const match of findCountries(withoutZones)) {
    if (!scope.countries.includes(match.code)) scope.countries.push(match.code);
  }
  scope.timezones = parseTimezones(text);
  return scope;
}

export function mergeScopes(a: RemoteScope, b: RemoteScope): RemoteScope {
  return {
    worldwide: a.worldwide || b.worldwide,
    countries: [...new Set([...a.countries, ...b.countries])],
    regions: [...new Set([...a.regions, ...b.regions])],
    timezones: [...a.timezones, ...b.timezones],
  };
}

export function describeScope(scope: RemoteScope): string {
  if (scope.worldwide) return "Worldwide";
  const regionNames: Record<Region, string> = {
    europe: "Europe", eu: "EU", eea: "EEA", dach: "DACH", nordics: "Nordics", benelux: "Benelux",
    mena: "MENA", "middle-east": "Middle East", africa: "Africa", emea: "EMEA",
    "north-america": "North America", latam: "LATAM", americas: "Americas",
    apac: "APAC", asia: "Asia", oceania: "Oceania",
  };
  const fmt = (n: number) => `UTC${n >= 0 ? "+" : "−"}${Math.abs(n)}`;
  const parts = [
    ...scope.regions.map((r) => regionNames[r]),
    ...scope.countries.map((c) => countryName(c)!),
    ...scope.timezones.map(([a, b]) => (a === b ? fmt(a) : `${fmt(a)} to ${fmt(b)}`)),
  ];
  return parts.join(", ") || "Unknown";
}

export type Eligibility = "yes" | "no" | "unknown";

/** Can someone living in `homeCode` apply to a remote job with this scope? */
export function remoteEligibility(scope: RemoteScope, homeCode: string | null): { eligible: Eligibility; why: string } {
  if (scope.worldwide) return { eligible: "yes", why: "Open worldwide" };
  if (scopeIsEmpty(scope)) return { eligible: "unknown", why: "The listing does not say where candidates can live" };
  const home = homeCode ? COUNTRY_BY_CODE.get(homeCode) : undefined;
  if (!home) return { eligible: "unknown", why: "Set your home country on the Profile page to check eligibility" };

  if (scope.countries.includes(home.code)) return { eligible: "yes", why: `${home.name} is listed` };
  const region = scope.regions.find((r) => home.regions.includes(r));
  if (region) return { eligible: "yes", why: `${home.name} is in ${describeScope({ ...emptyScope(), regions: [region] })}` };
  const zone = scope.timezones.find(([min, max]) => home.utc[0] <= max && home.utc[1] >= min);
  if (zone) return { eligible: "yes", why: `${home.name}'s time zone is within ${describeScope({ ...emptyScope(), timezones: [zone] })}` };
  return { eligible: "no", why: `Restricted to ${describeScope(scope)}` };
}
