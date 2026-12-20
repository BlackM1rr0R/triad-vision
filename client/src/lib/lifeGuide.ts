/**
 * "Almaniyada həyat kitabçası": the first month in Germany step by step, personalised by the destination city
 * (server lib/destinationCity → GET /account/countdowns `city`). Static data, no API keys: the city's own portal and
 * transport association for the big cities, otherwise a Google Maps search in the city. Progress: area "lifeguide",
 * item `step:<key>` (lib/learningProgress).
 */

export type GuideWeek = 1 | 2 | 3 | 4;
export interface GuideStep {
  key: string;
  /** Week of the first month in which the step is usually done. */
  week: GuideWeek;
  /** German office / shop searched on the map (not translated). */
  office: string;
  /** Nationwide official page (null: city-specific or none). */
  link: string | null;
}

/** In order of the first month. Keys match the copy `fw.first30.items.<key>`. */
export const GUIDE_STEPS: readonly GuideStep[] = [
  { key: 'sim', week: 1, office: 'Mobilfunk Shop', link: null },
  { key: 'anmeldung', week: 1, office: 'Bürgeramt', link: null },
  { key: 'ticket', week: 1, office: 'Kundenzentrum', link: 'https://www.bahn.de/angebot/regio/deutschland-ticket' },
  { key: 'bank', week: 2, office: 'Bank', link: null },
  { key: 'krankenkasse', week: 2, office: 'Krankenkasse', link: null },
  { key: 'steuerid', week: 3, office: 'Finanzamt', link: 'https://www.bzst.de/DE/Privatpersonen/SteuerlicheIdentifikationsnummer/steuerlicheidentifikationsnummer_node.html' },
  { key: 'rente', week: 3, office: 'Deutsche Rentenversicherung', link: 'https://www.deutsche-rentenversicherung.de' },
  { key: 'rundfunk', week: 3, office: 'Rundfunkbeitrag', link: 'https://www.rundfunkbeitrag.de' },
  { key: 'hausarzt', week: 4, office: 'Hausarzt', link: 'https://www.116117.de' },
  { key: 'aufenthalt', week: 4, office: 'Ausländerbehörde', link: null },
] as const;

export const stepItemId = (key: string) => `step:${key}`;

interface CityInfo {
  name: string;
  /** Official city portal (Bürgeramt appointments are booked there). */
  portal: string;
  /** Local transport association / operator for the monthly ticket. */
  transport: string;
}

const CITIES: Record<string, CityInfo> = {
  berlin: { name: 'Berlin', portal: 'https://service.berlin.de/dienstleistung/120686/', transport: 'BVG' },
  hamburg: { name: 'Hamburg', portal: 'https://www.hamburg.de', transport: 'HVV' },
  muenchen: { name: 'München', portal: 'https://stadt.muenchen.de', transport: 'MVV' },
  koeln: { name: 'Köln', portal: 'https://www.stadt-koeln.de', transport: 'KVB' },
  frankfurt: { name: 'Frankfurt am Main', portal: 'https://frankfurt.de', transport: 'RMV' },
  stuttgart: { name: 'Stuttgart', portal: 'https://www.stuttgart.de', transport: 'VVS' },
  duesseldorf: { name: 'Düsseldorf', portal: 'https://www.duesseldorf.de', transport: 'Rheinbahn (VRR)' },
  leipzig: { name: 'Leipzig', portal: 'https://www.leipzig.de', transport: 'LVB' },
  dresden: { name: 'Dresden', portal: 'https://www.dresden.de', transport: 'DVB' },
  hannover: { name: 'Hannover', portal: 'https://www.hannover.de', transport: 'GVH' },
  nuernberg: { name: 'Nürnberg', portal: 'https://www.nuernberg.de', transport: 'VGN' },
  dortmund: { name: 'Dortmund', portal: 'https://www.dortmund.de', transport: 'DSW21 (VRR)' },
  bremen: { name: 'Bremen', portal: 'https://www.service.bremen.de', transport: 'BSAG' },
  essen: { name: 'Essen', portal: 'https://www.essen.de', transport: 'Ruhrbahn (VRR)' },
  duisburg: { name: 'Duisburg', portal: 'https://www.duisburg.de', transport: 'DVG (VRR)' },
  bonn: { name: 'Bonn', portal: 'https://www.bonn.de', transport: 'SWB (VRS)' },
  mannheim: { name: 'Mannheim', portal: 'https://www.mannheim.de', transport: 'rnv (VRN)' },
  augsburg: { name: 'Augsburg', portal: 'https://www.augsburg.de', transport: 'swa (AVV)' },
  bielefeld: { name: 'Bielefeld', portal: 'https://www.bielefeld.de', transport: 'moBiel' },
  kempten: { name: 'Kempten (Allgäu)', portal: 'https://www.kempten.de', transport: 'mona' },
};

/** "Frankfurt am Main" → "frankfurt", "München" → "muenchen", "Kempten (Allgäu)" → "kempten". */
export const cityKey = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const base = raw
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(am main|an der ruhr|stadt)\b/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim();
  if (!base) return null;
  const aliases: Record<string, string> = { munich: 'muenchen', munchen: 'muenchen', cologne: 'koeln', koln: 'koeln', nuremberg: 'nuernberg', nurnberg: 'nuernberg', hanover: 'hannover', dusseldorf: 'duesseldorf', frankfurt: 'frankfurt' };
  const first = base.split(' ')[0];
  return aliases[base] ?? aliases[first] ?? (CITIES[base] ? base : CITIES[first] ? first : base.replace(/ /g, '-'));
};

export const mapsSearch = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

export interface ResolvedStep extends GuideStep {
  /** Official page for this step (city portal for the Anmeldung in a known city). */
  officialUrl: string | null;
  mapUrl: string;
  /** Transport operator for the ticket step in a known city. */
  transport: string | null;
}

/** The guide for a destination city (null / unknown city: nationwide links + map searches without a city). */
export const resolveCityGuide = (city: string | null | undefined) => {
  const key = cityKey(city);
  const info = key ? (CITIES[key] ?? null) : null;
  const name = info?.name ?? (city?.trim() || null);
  const steps: ResolvedStep[] = GUIDE_STEPS.map((s) => ({
    ...s,
    officialUrl: s.key === 'anmeldung' ? (info?.portal ?? null) : s.link,
    mapUrl: mapsSearch(name ? `${s.office} ${name}` : s.office),
    transport: s.key === 'ticket' ? (info?.transport ?? null) : null,
  }));
  return { city: name, known: !!info, portal: info?.portal ?? null, steps };
};

/** Steps of a week, and how many of all steps are done. */
export const guideProgress = (done: ReadonlySet<string>) => {
  const total = GUIDE_STEPS.length;
  const count = GUIDE_STEPS.filter((s) => done.has(stepItemId(s.key))).length;
  const next = GUIDE_STEPS.find((s) => !done.has(stepItemId(s.key))) ?? null;
  return { done: count, total, pct: Math.round((count / total) * 100), next: next?.key ?? null };
};
