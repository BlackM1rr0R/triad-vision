/**
 * Place matching for job alerts (pure): the waitlist's city / Bundesland preference and the optional city of a
 * profession alert. No geo service: names only, umlauts folded, Bundesland → its larger cities.
 */

/** "München" → "muenchen", "Baden-Württemberg" → "badenwuerttemberg" (umlauts folded, accents and punctuation dropped). */
export const normalizePlace = (s: string | null | undefined) =>
  (s ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * The 16 Bundesländer (German, English and common Azerbaijani / Russian spellings) with their larger cities, so a
 * preference "Bayern" matches a vacancy in Nürnberg. Vacancy cities outside these lists only match by name.
 */
export const GERMAN_STATES: { names: string[]; cities: string[] }[] = [
  { names: ['Baden-Württemberg', 'Baden-Wuerttemberg', 'Баден-Вюртемберг'], cities: ['Stuttgart', 'Mannheim', 'Karlsruhe', 'Freiburg', 'Heidelberg', 'Ulm', 'Heilbronn', 'Pforzheim', 'Reutlingen', 'Esslingen', 'Ludwigsburg', 'Tübingen', 'Konstanz', 'Sindelfingen', 'Böblingen', 'Friedrichshafen', 'Aalen', 'Offenburg', 'Villingen-Schwenningen'] },
  { names: ['Bayern', 'Bavaria', 'Bavariya', 'Бавария'], cities: ['München', 'Munich', 'Nürnberg', 'Nuremberg', 'Augsburg', 'Regensburg', 'Ingolstadt', 'Würzburg', 'Fürth', 'Erlangen', 'Bamberg', 'Bayreuth', 'Landshut', 'Passau', 'Rosenheim', 'Kempten', 'Aschaffenburg', 'Schweinfurt', 'Neu-Ulm'] },
  { names: ['Berlin', 'Берлин'], cities: ['Berlin'] },
  { names: ['Brandenburg', 'Бранденбург'], cities: ['Potsdam', 'Cottbus', 'Brandenburg an der Havel', 'Frankfurt (Oder)', 'Oranienburg', 'Eberswalde'] },
  { names: ['Bremen', 'Бремен'], cities: ['Bremen', 'Bremerhaven'] },
  { names: ['Hamburg', 'Гамбург'], cities: ['Hamburg'] },
  { names: ['Hessen', 'Hesse', 'Гессен'], cities: ['Frankfurt', 'Frankfurt am Main', 'Wiesbaden', 'Kassel', 'Darmstadt', 'Offenbach', 'Hanau', 'Gießen', 'Marburg', 'Fulda', 'Rüsselsheim', 'Bad Homburg'] },
  { names: ['Mecklenburg-Vorpommern', 'Мекленбург-Передняя Померания'], cities: ['Rostock', 'Schwerin', 'Neubrandenburg', 'Stralsund', 'Greifswald', 'Wismar'] },
  { names: ['Niedersachsen', 'Lower Saxony', 'Нижняя Саксония'], cities: ['Hannover', 'Hanover', 'Braunschweig', 'Oldenburg', 'Osnabrück', 'Wolfsburg', 'Göttingen', 'Salzgitter', 'Hildesheim', 'Delmenhorst', 'Wilhelmshaven', 'Lüneburg', 'Celle', 'Emden'] },
  { names: ['Nordrhein-Westfalen', 'North Rhine-Westphalia', 'NRW', 'Северный Рейн-Вестфалия'], cities: ['Köln', 'Cologne', 'Düsseldorf', 'Dortmund', 'Essen', 'Duisburg', 'Bochum', 'Wuppertal', 'Bielefeld', 'Bonn', 'Münster', 'Mönchengladbach', 'Gelsenkirchen', 'Aachen', 'Krefeld', 'Oberhausen', 'Hagen', 'Hamm', 'Mülheim', 'Leverkusen', 'Solingen', 'Herne', 'Neuss', 'Paderborn', 'Recklinghausen', 'Siegen', 'Gütersloh'] },
  { names: ['Rheinland-Pfalz', 'Rhineland-Palatinate', 'Рейнланд-Пфальц'], cities: ['Mainz', 'Ludwigshafen', 'Koblenz', 'Trier', 'Kaiserslautern', 'Worms', 'Neuwied', 'Speyer'] },
  { names: ['Saarland', 'Саар'], cities: ['Saarbrücken', 'Neunkirchen', 'Homburg', 'Völklingen', 'Saarlouis'] },
  { names: ['Sachsen', 'Saxony', 'Саксония'], cities: ['Leipzig', 'Dresden', 'Chemnitz', 'Zwickau', 'Plauen', 'Görlitz', 'Freiberg', 'Bautzen'] },
  { names: ['Sachsen-Anhalt', 'Saxony-Anhalt', 'Саксония-Анхальт'], cities: ['Magdeburg', 'Halle', 'Halle (Saale)', 'Dessau', 'Dessau-Roßlau', 'Wittenberg'] },
  { names: ['Schleswig-Holstein', 'Шлезвиг-Гольштейн'], cities: ['Kiel', 'Lübeck', 'Flensburg', 'Neumünster', 'Norderstedt', 'Elmshorn'] },
  { names: ['Thüringen', 'Thuringia', 'Тюрингия'], cities: ['Erfurt', 'Jena', 'Gera', 'Weimar', 'Gotha', 'Nordhausen', 'Eisenach'] },
];

const STATE_INDEX = GERMAN_STATES.map((s) => ({ names: s.names.map(normalizePlace).filter(Boolean), cities: s.cities.map(normalizePlace).filter(Boolean) }));

const sameOrContains = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a)));

/**
 * Does a vacancy's city fit the preference? No preference, or a vacancy without a city: yes. Else the city names
 * match (umlauts folded; "Frankfurt" ~ "Frankfurt am Main"), or the preference names a Bundesland and the vacancy is in
 * one of its listed cities.
 */
export const placeMatches = (preference: string | null | undefined, vacancyCity: string | null | undefined) => {
  const p = normalizePlace(preference);
  const c = normalizePlace(vacancyCity);
  if (!p || !c) return true;
  if (sameOrContains(p, c)) return true;
  const state = STATE_INDEX.find((s) => s.names.includes(p));
  return !!state && (state.cities.some((x) => sameOrContains(x, c)) || state.names.some((n) => c.includes(n)));
};
