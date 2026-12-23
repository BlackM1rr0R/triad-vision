/**
 * "Bu iş təklifi saxtadır?" (/offer-check): rule-based red-flag detector for a pasted job-offer message.
 * Pure and deterministic; it runs ONLY in the browser, the text is never sent anywhere.
 *
 * The text is normalised first (lower case, no diacritics: ə→e, ı→i, ö→o, ü→u, ş→s, ç→c, ğ→g, ä→a, ß→ss, й→и, ё→е),
 * so the patterns below are written in that plain form and work for az / ru / en / tr / de alike.
 * It is an automatic check and never a guarantee: the page says so.
 */

export type FlagSeverity = 'high' | 'medium' | 'low';
export type RiskLevel = 'low' | 'medium' | 'high';

export type FlagId =
  | 'upfrontPayment'
  | 'guaranteedVisa'
  | 'touristVisa'
  | 'personalPayment'
  | 'noContract'
  | 'highSalary'
  | 'pressure'
  | 'passportToChat'
  | 'noGermanNoDocs'
  | 'freeEverything'
  | 'chatOnly';

export type PositiveId = 'contract' | 'authority' | 'website';

export interface Flag {
  id: FlagId;
  severity: FlagSeverity;
}

export interface OfferResult {
  /** Nothing (or almost nothing) was pasted: no verdict. */
  empty: boolean;
  level: RiskLevel;
  /** 0-100, drives the meter. */
  score: number;
  flags: Flag[];
  positives: PositiveId[];
}

const WEIGHT: Record<FlagSeverity, number> = { high: 50, medium: 20, low: 10 };
const POSITIVE_WEIGHT = 15;
const MIN_LENGTH = 12;
const SALARY_LIMIT = 4000;

/** Lower case, strip diacritics, a few letter folds. */
export const normalize = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ə/g, 'e')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ');

const TOURIST = '(?:turist|tourist|туристическ|schengen|шенген|sengen|touristen)';
const VISA = '(?:viz[aeıi]|visa|visum|виз)';
const WORKWORD = '(?:isle|calis|\\bis\\b|\\bise\\b|work|job|работ|arbeit|isci)';

const PATTERNS: Record<Exclude<FlagId, 'highSalary' | 'chatOnly'>, RegExp[]> = {
  upfrontPayment: [
    // az
    /(qabaqcadan|evvelceden|avans|ilkin)\s+(odenis|odeme|pul|haqq)/,
    /viz[ae]\s+(haqqi|pulu|xerci|ucun\s+(odenis|pul))/,
    /muqavileden\s+evvel\s+(odenis|pul)/,
    /(odenis|pul)\s+(edin|gonderin|kocurun|kocur)/,
    // ru
    /предоплат|(^|\s)аванс/,
    /(оплат|заплат)\w*\s+(за\s+)?(виз|оформлен|документ|трудоустройств)/,
    /перевед\w+\s+(деньги|средства|сумму)/,
    // en
    /(upfront|advance|deposit|registration|processing)\s+(payment|fee|fees)/,
    /pay\s+(first|before|in\s+advance|upfront)/,
    /you\s+(must|need\s+to|have\s+to|should|will)\s+pay/,
    /(pay|paying)\s+(for\s+)?(the\s+|your\s+)?visa\s+(fee|first|yourself|before)/,
    /visa\s+(fee|fees|payment)\s+(must|to\s+be)\s+paid/,
    /send\s+(me\s+)?(the\s+)?(money|payment|fee)/,
    // tr
    /pesin\s+(odeme|ucret|para)|on\s?odeme|once\s+(odeme|para)|kayit\s+ucreti/,
    /vize\s+(ucreti|parasi|bedeli)/,
    // de
    /vorkasse|vorauszahlung|anzahlung|(visa|visum)\s?gebuhr|bearbeitungsgebuhr|vermittlungsgebuhr|vorab\s+(bezahlen|uberweisen|zahlen)/,
  ],
  guaranteedVisa: [
    new RegExp(`${VISA}\\s+(zemanet|garantiya|garanti)`),
    /(100\s*%|zemanetli|garantili)\s+viz[ae]/,
    /viz[ae]\w*\s+(zemanet|garantiya)/,
    /viz[ae]\s+\d+\s*(gun|hefte)/,
    /гарантир\w*\s+(рабоч\w+\s+)?виз|виза\s+гарант|100\s*%\s*виз|виза\s+(за|через)\s+\d+\s+(дн|недел)/,
    /guarantee[d]?\s+(work\s+)?visa|visa\s+guarantee|100\s*%\s*(visa|approval)|visa\s+(in|within)\s+\d+\s*(days|weeks)/,
    /vize\s+garanti|vize\s+\d+\s+gun/,
    /(visum|visa)\s+garantiert|garantiert\w*\s+(visum|visa)|(visum|visa)\s+in\s+\d+\s+tagen/,
  ],
  touristVisa: [
    new RegExp(`${TOURIST}\\w*\\s*${VISA}\\w*[^.!?\\n]{0,60}${WORKWORD}`),
    new RegExp(`${WORKWORD}[^.!?\\n]{0,60}${TOURIST}\\w*\\s*${VISA}`),
    /по\s+туристическ\w+\s+виз\w+\s+(на\s+)?работ/,
  ],
  personalPayment: [
    /(sexsi|ferdi)\s+(kart|hesab)|karta\s+(kocur|pul)|kripto|usdt|bitcoin|\bbtc\b|western\s?union|moneygram/,
    /(на\s+)?(мою|личную|частную)\s+карт|на\s+карт[уы]|криптовалют|биткоин|вестерн\s?юнион/,
    /personal\s+(card|account)|(to|on)\s+my\s+(card|account)|crypto|gift\s?card/,
    /kisisel\s+(kart|hesap)|sahsi\s+(kart|hesap)|karta\s+gonder/,
    /private[rn]?\s+(karte|konto)|krypto|paysafe|gutscheincode/,
  ],
  noContract: [
    /muqavilesiz|(muqavile|sened)\w*\s+(yoxdur|sonra|olmadan)|rasmi\s+muqavile\s+yoxdur/,
    /без\s+(трудового\s+)?(договор|контракт)|договор\w*\s+(потом|позже|не\s+нужен|не\s+нужно)/,
    /no\s+(written\s+|work\s+)?contract|without\s+(a\s+)?(written\s+|work\s+)?contract|contract\s+(later|after|on\s+arrival)/,
    /sozlesmesiz|sozlesme\s+(yok|sonra|gerekmez|gerekmiyor)|sozlesme\s+olmadan/,
    /ohne\s+(arbeits)?vertrag|kein(en)?\s+(arbeits)?vertrag|vertrag\s+(spater|vor\s+ort)/,
  ],
  pressure: [
    /bu\s+gun\s+son|yalniz\s+bu\s+gun|sonuncu\s+(yer|imkan|sans)|mehdud\s+(sayda|yer)|az\s+sayda\s+yer|yerler\s+(bitir|tukenir)|indi\s+odeyin/,
    /только\s+сегодня|сегодня\s+последн|осталос\w*\s+(\d+\s+)?мест|ограниченн\w+\s+(колич|числ|мест)|последн\w+\s+(мест|шанс)|успей/,
    /today\s+only|last\s+(few\s+)?(places|spots|slots|chance)|limited\s+(places|spots|slots)|hurry\s+up|act\s+(now|fast)|only\s+\d+\s+(places|spots|slots)\s+(left|remaining)?/,
    /sadece\s+bugun|son\s+(\d+\s+)?(kontenjan|yer|sans)|sinirli\s+(kontenjan|sayida|yer)|acele\s+et/,
    /nur\s+heute|letzte\s+(platze|chance)|begrenzte\s+(platze|anzahl)|sofort\s+(zahlen|uberweisen)/,
  ],
  passportToChat: [
    /pasport\w*\s+(sekil|foto|skan|kopya|surat)\w*|(sekil|foto|skan)\w*\s+pasport/,
    /(^|\s)(gonder|atin|at\b)\w*[^.!?\n]{0,40}(pasport|sexsiyyet\s+vesiqe)|pasport\w*[^.!?\n]{0,30}(gonder|atin|yollay)/,
    /(фото|скан|копи[юя])\s+паспорт|(отправ|скин|пришл)\w*[^.!?\n]{0,40}паспорт/,
    /(send|share|whatsapp)\w*[^.!?\n]{0,40}(passport|id\s+card)|passport\s+(photo|copy|scan|picture)|photo\s+of\s+(your\s+)?passport/,
    /pasaport\w*\s+(fotograf|foto|kopya|tarama)|(gonder|yolla)\w*[^.!?\n]{0,40}pasaport/,
    /(reisepass|ausweis|pass)\w*\s*(foto|kopie|scan)|(schick|send)\w*[^.!?\n]{0,40}(reisepass|ausweis)/,
  ],
  noGermanNoDocs: [
    /(alman|dil)\w*[^.!?\n]{0,25}(lazim\s+deyil|teleb\s+olunmur|teleb\s+edilmir)/,
    /(sened|diplom|tecrube|ixtisas)\w*\s+(lazim\s+deyil|teleb\s+olunmur|teleb\s+edilmir)/,
    /без\s+(знани\w+\s+)?(немецк\w+\s+)?(язык|знани)|язык\w*\s+не\s+(нужен|нужно|требуется)|без\s+документ|документ\w*\s+не\s+(нужны|нужно|требуются)/,
    /no\s+(german|language)\s+(is\s+)?(needed|required|necessary)|(german|language)\s+(is\s+)?not\s+(needed|required)|without\s+(knowing\s+)?german|no\s+(documents?|papers|diploma|qualifications?)\s+(is\s+|are\s+)?(needed|required)/,
    /almanca\s+(bilmek\s+)?(gerekmez|gerekmiyor|sart\s+degil)|dil\s+bilmeden|belgesiz|evraksiz|(belge|diploma)\s+(gerekmez|gerekmiyor)/,
    /kein(e)?\s+(deutsch|sprach)\w*\s*(kenntnisse)?\s*(notig|erforderlich|benotigt)|ohne\s+(deutsch|sprach|dokumente|papiere)|deutsch\w*\s+nicht\s+(notig|erforderlich)/,
  ],
  freeEverything: [
    /(pulsuz|odenissiz)\s+[^.!?\n]{0,30}(bilet|aviabilet|yasayis|yataqxana|menzil|yemek)|(bilet|yasayis|yataqxana)\s+(pulsuz|bizdendir|bizden)/,
    /(бесплатн\w+|за\s+наш\s+счет|за\s+счет\s+компании)\s+[^.!?\n]{0,30}(билет|перелет|жиль|проживан|питани)/,
    /free\s+(flight|ticket|plane|airfare|housing|accommodation|food|meals|apartment)|(flight|ticket|accommodation|housing)\s+(is\s+)?(free|paid\s+by\s+us)/,
    /(ucretsiz|bedava)\s+[^.!?\n]{0,30}(bilet|ucus|konaklama|yemek|ev\b)|konaklama\s+(ucretsiz|bizden)/,
    /(kostenlos\w*|gratis)\s+[^.!?\n]{0,30}(flug|ticket|unterkunft|wohnung|verpflegung)|flug\s+(kostenlos|gratis)/,
  ],
};

const SEVERITY: Record<FlagId, FlagSeverity> = {
  upfrontPayment: 'high',
  guaranteedVisa: 'high',
  touristVisa: 'high',
  personalPayment: 'high',
  noContract: 'medium',
  highSalary: 'medium',
  pressure: 'medium',
  passportToChat: 'medium',
  noGermanNoDocs: 'medium',
  freeEverything: 'low',
  chatOnly: 'low',
};

const ORDER: FlagId[] = [
  'upfrontPayment',
  'guaranteedVisa',
  'touristVisa',
  'personalPayment',
  'noContract',
  'highSalary',
  'pressure',
  'passportToChat',
  'noGermanNoDocs',
  'freeEverything',
  'chatOnly',
];

const MONEY = '(\\d{1,2}[ .,]\\d{3}|\\d{4,5})';
const CUR = '(?:€|eur\\b|euro|avro|evro|евро)';
const SKILLED = /ingenieur|engineer|muhendis|doctor|arzt|vrach|врач|инженер|hekim|ärzt|anwalt|lawyer|software|informatik|developer/;

/** Highest monthly-looking amount in euros (or "net 5000") in the text, 0 when none. */
export const maxEuroAmount = (n: string): number => {
  let max = 0;
  const grab = (re: RegExp, idx: number) => {
    for (const m of n.matchAll(re)) {
      const value = Number(m[idx].replace(/[ .,]/g, ''));
      if (Number.isFinite(value) && value > max) max = value;
    }
  };
  grab(new RegExp(`${MONEY}\\s*${CUR}`, 'g'), 1);
  grab(new RegExp(`${CUR}\\s*${MONEY}`, 'g'), 1);
  grab(new RegExp(`(?:net|netto|нетто|чисто\\w*)\\s*:?\\s*${MONEY}`, 'g'), 1);
  return max;
};

const CHAT = /whatsapp|vatsap|ватсап|вотсап|wa\.me|telegram|телеграм|viber|вайбер|\+\d[\d ()-]{8,}/;
const COMPANY = /https?:|www\.|[a-z0-9-]+\.(?:de|com|az|org|net|eu|ru|tr)\b|gmbh|\bmmc\b|\bllc\b|\bag\b|\bkg\b|\bооо\b|\bug\b|\be\.k\./;
const URL_RE = /https?:\/\/|www\.|[a-z0-9-]+\.(?:de|com|az|org|net|eu)\b/;

const POSITIVES: Record<PositiveId, RegExp[]> = {
  contract: [
    /arbeitsvertrag|schriftlich\w*\s+(arbeits)?vertrag/,
    /(emek|isci|yazili|rasmi)\s+muqavile/,
    /трудов\w+\s+договор|официальн\w+\s+договор|письменн\w+\s+договор/,
    /(employment|work|written)\s+contract/,
    /(is|calisma)\s+sozlesme/,
  ],
  authority: [/bundesagentur|arbeitsagentur|anerkennung|make\s+it\s+in\s+germany|bamf|nostrifikasiya|taninma|признани\w+\s+диплом|diploma\s+recognition|recognition\s+of/],
  website: [], // set from URL_RE / COMPANY below
};

const any = (n: string, res: RegExp[]) => res.some((re) => re.test(n));

/** Check one pasted offer. Pure: the same text always gives the same result. */
export function checkOffer(text: string): OfferResult {
  const n = normalize(text ?? '').trim();
  if (n.length < MIN_LENGTH) return { empty: true, level: 'low', score: 0, flags: [], positives: [] };

  const hit = new Set<FlagId>();
  for (const id of ORDER) {
    if (id === 'highSalary') {
      if (maxEuroAmount(n) >= SALARY_LIMIT && !SKILLED.test(n)) hit.add(id);
    } else if (id === 'chatOnly') {
      if (CHAT.test(n) && !COMPANY.test(n)) hit.add(id);
    } else if (any(n, PATTERNS[id])) {
      hit.add(id);
    }
  }

  const positives: PositiveId[] = [];
  if (!hit.has('noContract') && any(n, POSITIVES.contract)) positives.push('contract');
  if (any(n, POSITIVES.authority)) positives.push('authority');
  if (URL_RE.test(n) || /gmbh|\bmmc\b/.test(n)) positives.push('website');

  const flags: Flag[] = ORDER.filter((id) => hit.has(id)).map((id) => ({ id, severity: SEVERITY[id] }));
  const raw = flags.reduce((sum, f) => sum + WEIGHT[f.severity], 0);
  const bonus = Math.min(positives.length, 2) * POSITIVE_WEIGHT;
  const score = Math.max(0, Math.min(100, raw - (raw > 0 ? bonus : 0)));
  const anyHigh = flags.some((f) => f.severity === 'high');
  const level: RiskLevel = anyHigh || score >= 50 ? 'high' : score >= 20 ? 'medium' : 'low';
  return { empty: false, level, score: anyHigh ? Math.max(score, 55) : score, flags, positives };
}
