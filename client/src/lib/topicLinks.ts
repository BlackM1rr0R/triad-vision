import type { SiteLocale } from '@/i18n';

/**
 * Internal links to the pages that should rank (guides and profession hubs), with the page's own target term as
 * the link text (server/src/lib/seoKeywordMap.ts). Shown in the footer of every public page and as a block on the
 * matching overview pages (components/seo/TopicLinks.tsx). Static on purpose: the links are in the first HTML of
 * every page without another query. server/tests/unit/topicLinks.test.ts checks every path against the shipped
 * guides, hubs and static pages.
 */
export type TopicGroup = 'work' | 'visa' | 'recognition' | 'employer' | 'professions';
export type TopicLink = readonly [path: string, label: string];

const HUBS = ['truck-driver', 'cook', 'nurse', 'care-worker', 'electrician', 'construction-worker', 'courier', 'warehouse', 'hospitality', 'agriculture', 'mechatronics', 'it-specialist'] as const;
const hubs = (...labels: string[]): TopicLink[] => HUBS.map((h, i) => [`/for/${h}`, labels[i]] as const);
const g = (slug: string, label: string): TopicLink => [`/guides/${slug}`, label];

export const TOPIC_LINKS: Record<SiteLocale, Record<TopicGroup, TopicLink[]>> = {
  az: {
    work: [
      g('almaniyada-is-azerbaycandan', 'Almaniyada iş'),
      ['/jobs/germany', 'Almaniyada iş elanları'],
      g('almaniyada-surucu-isi-ce', 'Almaniyada sürücü işi'),
      g('almaniyada-tibb-bacisi-pflege', 'Almaniyada tibb bacısı işi'),
      g('almaniyada-maaslar-ve-vergiler', 'Almaniyada maaşlar və vergilər'),
      g('almaniyada-yasamaq-ucun-ayliq-xercler', 'Almaniyada aylıq xərclər'),
      ['/offer-check', 'İş təklifi saxtadırmı?'],
    ],
    visa: [
      g('almaniya-is-vizasi', 'Almaniya iş vizası'),
      g('almaniya-is-vizasi-ucun-senedler', 'Almaniya iş vizası üçün sənədlər'),
      g('tlscontact-baki-almaniya-is-vizasi', 'TLScontact Bakı: viza müraciəti'),
      g('almaniya-ixtisasli-isci-vizasi-18a-18b', 'İxtisaslı işçi vizası'),
      g('almaniya-imkan-karti-chancenkarte', 'Almaniya İmkan Kartı'),
      g('almaniya-mavi-kart-blaue-karte', 'Almaniya Mavi Kart'),
      g('almaniyada-ausbildung-viza', 'Almaniyada Ausbildung'),
      g('almaniyaya-aile-birlesmesi-familiennachzug', 'Almaniyaya ailə birləşməsi'),
    ],
    recognition: [
      g('almaniyada-diplomun-taninmasi-anerkennung', 'Almaniyada diplomun tanınması'),
      g('almaniyada-hekim-diplomunun-taninmasi', 'Həkim diplomu'),
      g('almaniyada-stomatoloq-diplomunun-taninmasi', 'Stomatoloq diplomu'),
      g('almaniyada-muhendis-diplomunun-taninmasi', 'Mühəndis diplomu'),
      g('almaniyada-elektrik-diplomunun-taninmasi', 'Elektrik diplomu'),
      g('almaniyada-aspaz-diplomunun-taninmasi', 'Aşpaz diplomu'),
      g('almaniyada-muhasib-diplomunun-taninmasi', 'Mühasib diplomu'),
      g('almaniyada-tikinti-ixtisaslarinin-taninmasi', 'Tikinti ixtisasları'),
    ],
    employer: [],
    professions: hubs('TIR sürücüsü', 'Aşpaz', 'Tibb bacısı', 'Qulluq işçisi', 'Elektrik', 'İnşaat işçisi', 'Kuryer', 'Anbar işçisi', 'Otel və restoran', 'Kənd təsərrüfatı', 'Mexatronik', 'İT mütəxəssisi'),
  },
  de: {
    work: [
      ['/for-workers', 'Arbeiten in Deutschland'],
      ['/jobs/germany', 'Jobbörse Deutschland'],
      g('pflegekraft-deutschland-anerkennung', 'Pflegekraft in Deutschland'),
      ['/for/truck-driver', 'LKW-Fahrer in Deutschland'],
      ['/salary-calculator', 'Brutto-Netto-Rechner'],
      ['/offer-check', 'Jobangebot prüfen'],
    ],
    visa: [
      ['/visas', 'Arbeitsvisum Deutschland'],
      g('chancenkarte-deutschland', 'Chancenkarte'),
      g('blaue-karte-eu', 'Blaue Karte EU'),
      g('ausbildung-deutschland-visum', 'Ausbildung in Deutschland'),
      g('familiennachzug-deutschland', 'Familiennachzug nach Deutschland'),
    ],
    recognition: [
      g('anerkennung-auslaendischer-abschluesse', 'Anerkennung ausländischer Abschlüsse'),
      g('anerkennung-arzt-approbation', 'Ärzte'),
      g('anerkennung-zahnarzt-approbation', 'Zahnärzte'),
      g('anerkennung-ingenieur-ausland', 'Ingenieure'),
      g('anerkennung-elektroniker-ausland', 'Elektroniker'),
      g('anerkennung-koch-ausland', 'Köche'),
      g('anerkennung-buchhalter-ausland', 'Buchhalter'),
      g('bauberufe-anerkennung-deutschland', 'Bauberufe'),
    ],
    employer: [
      g('fachkraefte-aus-aserbaidschan', 'Fachkräfte aus Aserbaidschan einstellen'),
      g('berufskraftfahrer-aus-drittstaaten', 'Berufskraftfahrer aus Drittstaaten einstellen'),
      g('pflegekraefte-aus-dem-ausland', 'Pflegekräfte aus dem Ausland einstellen'),
      g('azubis-aus-dem-ausland', 'Azubis aus dem Ausland gewinnen'),
      g('beschleunigtes-fachkraefteverfahren-81a', 'Beschleunigtes Fachkräfteverfahren'),
      ['/employer-cost-calculator', 'Arbeitgeberkosten berechnen'],
    ],
    professions: hubs('LKW-Fahrer', 'Koch', 'Pflegefachkraft', 'Pflegehelfer', 'Elektriker', 'Bauarbeiter', 'Kurier', 'Lagerarbeiter', 'Hotel und Gastronomie', 'Landwirtschaft', 'Mechatroniker', 'IT-Fachkraft'),
  },
  en: {
    work: [
      ['/for-workers', 'Work in Germany'],
      ['/jobs/germany', 'Germany job search'],
      g('truck-driver-jobs-germany', 'Truck driver jobs in Germany'),
      g('nursing-jobs-germany', 'Nursing jobs in Germany'),
      ['/salary-calculator', 'Salary calculator Germany'],
      ['/offer-check', 'Check a job offer'],
    ],
    visa: [
      g('germany-work-visa', 'Germany work visa'),
      g('tlscontact-baku-german-work-visa', 'TLScontact Baku: visa application'),
      g('germany-opportunity-card-chancenkarte', 'Germany Opportunity Card'),
      g('eu-blue-card-germany', 'EU Blue Card Germany'),
      g('ausbildung-germany-vocational-training-visa', 'Ausbildung in Germany'),
      g('family-reunification-germany', 'Family reunification in Germany'),
    ],
    recognition: [
      g('foreign-qualification-recognition-germany', 'Diploma recognition in Germany'),
      g('doctor-approbation-germany', 'Doctors'),
      g('dentist-approbation-germany', 'Dentists'),
      g('engineer-degree-recognition-germany', 'Engineers'),
      g('electrician-qualification-recognition-germany', 'Electricians'),
      g('cook-chef-qualification-recognition-germany', 'Cooks and chefs'),
      g('accountant-qualification-recognition-germany', 'Accountants'),
      g('construction-trades-germany-recognition', 'Construction trades'),
    ],
    employer: [g('hire-skilled-workers-azerbaijan', 'Hire skilled workers from Azerbaijan'), ['/employer-cost-calculator', 'Employer cost calculator']],
    professions: hubs('Truck driver', 'Cook', 'Nurse', 'Care worker', 'Electrician', 'Construction worker', 'Courier', 'Warehouse worker', 'Hotel and restaurant', 'Agriculture', 'Mechatronics', 'IT specialist'),
  },
  ru: {
    work: [
      ['/for-workers', 'Работа в Германии'],
      g('rabota-v-germanii-dlya-azerbaidzhancev', 'Работа в Германии для азербайджанцев'),
      ['/jobs/germany', 'Поиск работы в Германии'],
      g('rabota-voditelem-v-germanii', 'Работа водителем в Германии'),
      g('rabota-medsestroi-v-germanii', 'Работа медсестрой в Германии'),
      g('zarplaty-v-germanii-brutto-netto', 'Зарплаты в Германии'),
      g('stoimost-zhizni-v-germanii', 'Стоимость жизни в Германии'),
    ],
    visa: [
      g('rabochaya-viza-v-germaniyu', 'Рабочая виза в Германию'),
      g('dokumenty-na-rabochuyu-vizu-v-germaniyu', 'Документы на рабочую визу в Германию'),
      g('tlscontact-baku-rabochaya-viza-v-germaniyu', 'TLScontact Баку: подача на визу'),
      g('viza-kvalificirovannogo-specialista-18a-18b', 'Виза квалифицированного специалиста'),
      g('karta-vozmozhnostei-germaniya-chancenkarte', 'Карта возможностей'),
      g('golubaya-karta-es-germaniya', 'Голубая карта ЕС'),
      g('ausbildung-v-germanii-viza', 'Ausbildung в Германии'),
      g('vossoedinenie-semi-germaniya', 'Воссоединение семьи в Германии'),
    ],
    recognition: [
      g('priznanie-diploma-v-germanii', 'Признание диплома в Германии'),
      g('podtverzhdenie-diploma-vracha-v-germanii', 'Врачи'),
      g('podtverzhdenie-diploma-stomatologa-v-germanii', 'Стоматологи'),
      g('podtverzhdenie-diploma-inzhenera-v-germanii', 'Инженеры'),
      g('podtverzhdenie-diploma-elektrika-v-germanii', 'Электрики'),
      g('podtverzhdenie-diploma-povara-v-germanii', 'Повара'),
      g('podtverzhdenie-diploma-bukhgaltera-v-germanii', 'Бухгалтеры'),
      g('stroitelnye-professii-v-germanii-priznanie', 'Строительные профессии'),
    ],
    employer: [],
    professions: hubs('Водитель', 'Повар', 'Медсестра', 'Помощник по уходу', 'Электрик', 'Строитель', 'Курьер', 'Работник склада', 'Отель и ресторан', 'Сельское хозяйство', 'Мехатроник', 'ИТ-специалист'),
  },
  tr: {
    work: [
      ['/for-workers', "Almanya'da iş"],
      g('azerbaycanlilar-icin-almanyada-is', "Azerbaycanlılar için Almanya'da iş"),
      ['/jobs/germany', 'Almanya iş arama'],
      g('almanyada-tir-soforu-is-ilanlari', "Almanya'da tır şoförü işi"),
      g('almanyada-hemsirelik-pflege', "Almanya'da hemşirelik"),
      g('almanyada-maaslar-brut-net-vergiler', "Almanya'da maaşlar"),
      g('almanyada-yasam-maliyeti', "Almanya'da yaşam maliyeti"),
    ],
    visa: [
      g('almanya-calisma-vizesi-sartlar', 'Almanya çalışma vizesi'),
      g('almanya-calisma-vizesi-belgeler', 'Almanya çalışma vizesi belgeleri'),
      g('almanya-nitelikli-isci-vizesi-18a-18b', 'Nitelikli işçi vizesi'),
      g('almanya-firsat-karti-chancenkarte', 'Almanya Fırsat Kartı'),
      g('almanya-mavi-kart-blaue-karte', 'AB Mavi Kart Almanya'),
      g('almanyada-ausbildung-meslek-egitimi', "Almanya'da Ausbildung"),
      g('almanya-aile-birlesimi-familiennachzug', 'Almanya aile birleşimi'),
    ],
    recognition: [g('almanyada-diploma-denkligi-anerkennung', "Almanya'da diploma denkliği"), ['/anerkennung', 'Denklik kontrolü']],
    employer: [],
    professions: hubs('Tır şoförü', 'Aşçı', 'Hemşire', 'Bakım görevlisi', 'Elektrikçi', 'İnşaat işçisi', 'Kurye', 'Depo işçisi', 'Otel ve restoran', 'Tarım', 'Mekatronik', 'BT uzmanı'),
  },
  uk: {
    work: [
      ['/for-workers', 'Робота в Німеччині'],
      ['/jobs/germany', 'Пошук роботи в Німеччині'],
      g('robota-vodiiem-u-nimechchyni', 'Робота водієм у Німеччині'),
      g('robota-medsestroiu-v-nimechchyni', 'Робота медсестрою в Німеччині'),
      g('zarplaty-v-nimechchyni-brutto-netto', 'Зарплати в Німеччині'),
      g('vartist-zhyttia-v-nimechchyni', 'Вартість життя в Німеччині'),
    ],
    visa: [
      g('robocha-viza-do-nimechchyny', 'Робоча віза до Німеччини'),
      g('dokumenty-na-robochu-vizu-do-nimechchyny', 'Документи на робочу візу до Німеччини'),
      g('viza-kvalifikovanoho-fakhivtsia-18a-18b', 'Віза кваліфікованого фахівця'),
      g('karta-mozhlyvostei-nimechchyna', 'Карта можливостей'),
      g('blakytna-karta-yes-nimechchyna', 'Блакитна карта ЄС'),
      g('ausbildung-nimechchyna-profesiine-navchannia', 'Ausbildung у Німеччині'),
      g('vozziednannia-simi-nimechchyna', 'Воззʼєднання сімʼї в Німеччині'),
    ],
    recognition: [g('vyznannia-dyploma-nimechchyna', 'Визнання диплома в Німеччині'), ['/anerkennung', 'Перевірка визнання']],
    employer: [],
    professions: hubs('Водій', 'Кухар', 'Медсестра', 'Доглядальник', 'Електрик', 'Будівельник', 'Курʼєр', 'Працівник складу', 'Готель і ресторан', 'Сільське господарство', 'Мехатронік', 'ІТ-фахівець'),
  },
};

/** Headings of the groups; `popular` is the footer strip. */
export const TOPIC_HEADINGS: Record<SiteLocale, Record<TopicGroup | 'popular', string>> = {
  az: { popular: 'Ən çox axtarılan mövzular', work: 'Almaniyada iş: bələdçilər', visa: 'Vizalar haqqında bələdçilər', recognition: 'Diplomun tanınması', employer: 'İşəgötürənlər üçün', professions: 'Peşənizi seçin' },
  de: { popular: 'Beliebte Themen', work: 'Arbeiten in Deutschland: Ratgeber', visa: 'Ratgeber zu Visa', recognition: 'Anerkennung von Abschlüssen', employer: 'Ratgeber für Arbeitgeber', professions: 'Nach Beruf' },
  en: { popular: 'Popular topics', work: 'Working in Germany: guides', visa: 'Visa guides', recognition: 'Diploma recognition', employer: 'Guides for employers', professions: 'By profession' },
  ru: { popular: 'Популярные темы', work: 'Работа в Германии: гиды', visa: 'Гиды по визам', recognition: 'Признание диплома', employer: 'Для работодателей', professions: 'По профессиям' },
  tr: { popular: 'Popüler konular', work: "Almanya'da çalışmak: rehberler", visa: 'Vize rehberleri', recognition: 'Diploma denkliği', employer: 'İşverenler için', professions: 'Mesleğe göre' },
  uk: { popular: 'Популярні теми', work: 'Робота в Німеччині: посібники', visa: 'Посібники про візи', recognition: 'Визнання диплома', employer: 'Для роботодавців', professions: 'За професіями' },
};

/** The footer strip: work and visa guides, the recognition guide and (German / English) the employer guides. */
export const footerTopics = (lng: SiteLocale): TopicLink[] => {
  const t = TOPIC_LINKS[lng];
  return [...t.work, ...t.visa, t.recognition[0], ...t.employer.filter(([p]) => p.startsWith('/guides/'))];
};
