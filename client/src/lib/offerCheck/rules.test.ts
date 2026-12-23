import { describe, expect, it } from 'vitest';
import { checkOffer, maxEuroAmount, normalize, type FlagId } from './rules';

const ids = (text: string): FlagId[] => checkOffer(text).flags.map((f) => f.id);

describe('offer check rules', () => {
  it('normalises diacritics', () => {
    expect(normalize('ŞƏXSİ Kart, Gebühr, Größe')).toBe('sexsi kart, gebuhr, grosse');
  });

  it('empty or very short text gives no verdict', () => {
    expect(checkOffer('').empty).toBe(true);
    expect(checkOffer('salam').empty).toBe(true);
  });

  it('az: upfront payment and guaranteed visa are high risk', () => {
    const r = checkOffer('Almaniyaya iş var! Viza haqqı üçün qabaqcadan ödəniş edin, viza zəmanətli 30 günə.');
    expect(r.level).toBe('high');
    expect(ids('Qabaqcadan ödəniş lazımdır, sonra müqavilə göndərərik')).toContain('upfrontPayment');
    expect(ids('100% zəmanətli viza, 30 günə hazır')).toContain('guaranteedVisa');
  });

  it('ru: prepayment, personal card, no contract', () => {
    expect(ids('Нужна предоплата за визу, переведите на карту. Договор потом.')).toEqual(expect.arrayContaining(['upfrontPayment', 'personalPayment', 'noContract']));
  });

  it('en: pay first, crypto, tourist visa to work', () => {
    expect(ids('You must pay the fee first and send USDT to my wallet.')).toEqual(expect.arrayContaining(['upfrontPayment', 'personalPayment']));
    expect(ids('Come on a Schengen tourist visa and we will find you work in Germany')).toContain('touristVisa');
  });

  it('tr: pesin ucret, sozlesmesiz, sahsi kart', () => {
    expect(ids('Vize ücreti peşin ödenecek, sözleşmesiz çalışma, şahsi karta gönderin')).toEqual(expect.arrayContaining(['upfrontPayment', 'noContract', 'personalPayment']));
  });

  it('de: Vorkasse, ohne Vertrag, Visum garantiert', () => {
    expect(ids('Visum garantiert in 14 Tagen! Zahlung per Vorkasse, ohne Arbeitsvertrag.')).toEqual(expect.arrayContaining(['upfrontPayment', 'guaranteedVisa', 'noContract']));
  });

  it('salary: 5000 net for an unskilled job is flagged, a skilled one is not', () => {
    expect(ids('Lagerarbeiter, netto 5000 € monatlich')).toContain('highSalary');
    expect(ids('Fahrer, 4.500 EUR im Monat')).toContain('highSalary');
    expect(ids('Software engineer, 5000 EUR gross per month at our company GmbH')).not.toContain('highSalary');
    expect(maxEuroAmount('lohn 2.400 € brutto')).toBe(2400);
    expect(ids('Maaş 2400 avro, anbar işçisi, ətraflı məlumat saytda')).not.toContain('highSalary');
  });

  it('pressure phrases', () => {
    expect(ids('Только сегодня! Осталось 3 места, платите сейчас')).toContain('pressure');
    expect(ids('Today only, limited places, hurry up')).toContain('pressure');
    expect(ids('Sadece bugün! Son 2 kontenjan')).toContain('pressure');
  });

  it('passport photo to a chat', () => {
    expect(ids('Pasportunuzun şəklini WhatsApp-a göndərin')).toContain('passportToChat');
    expect(ids('Отправьте скан паспорта в телеграм')).toContain('passportToChat');
    expect(ids('Please send a photo of your passport on WhatsApp')).toContain('passportToChat');
  });

  it('no German and no documents needed', () => {
    expect(ids('Alman dili bilmək lazım deyil, sənəd lazım deyil')).toContain('noGermanNoDocs');
    expect(ids('Без знания языка и без документов')).toContain('noGermanNoDocs');
    expect(ids('No German needed, no documents required')).toContain('noGermanNoDocs');
    expect(ids('Almanca gerekmez, belgesiz iş')).toContain('noGermanNoDocs');
    expect(ids('Keine Deutschkenntnisse nötig, ohne Dokumente')).toContain('noGermanNoDocs');
  });

  it('free flight and housing, chat only contact', () => {
    expect(ids('Free flight and free housing for everyone')).toContain('freeEverything');
    const r = checkOffer('Nemecko, rabota. Pishite v WhatsApp +49 170 1234567');
    expect(r.flags.map((f) => f.id)).toContain('chatOnly');
    expect(ids('Details: https://example-firma.de, WhatsApp +49 170 1234567')).not.toContain('chatOnly');
  });

  it('clean offer with Arbeitsvertrag and website scores low with positives', () => {
    const r = checkOffer('Wir suchen Lagerarbeiter (m/w/d) in Hamburg. Arbeitsvertrag nach deutschem Recht, 2.400 € brutto. Bewerbung über www.beispiel-logistik.de');
    expect(r.level).toBe('low');
    expect(r.flags).toHaveLength(0);
    expect(r.positives).toEqual(expect.arrayContaining(['contract', 'website']));
  });

  it('clean az offer scores low', () => {
    const r = checkOffer('Hamburqda anbar işçisi axtarılır. Əmək müqaviləsi alman qanunu ilə bağlanır. Müraciət: www.firma-logistik.de');
    expect(r.level).toBe('low');
  });

  it('clean ru and en and tr offers score low', () => {
    expect(checkOffer('Ищем водителя в Мюнхене. Трудовой договор, зарплата 2600 евро брутто. Сайт компании: www.firma.de').level).toBe('low');
    expect(checkOffer('We are hiring a warehouse worker in Berlin. Employment contract, gross pay 2,500 EUR. Apply at www.example-logistics.com').level).toBe('low');
    expect(checkOffer('Hamburg’da depo çalışanı aranıyor. İş sözleşmesi yapılır, brüt 2500 euro. Başvuru: www.firma.de').level).toBe('low');
  });

  it('"we pay for your visa" is not an upfront payment request', () => {
    expect(ids('Employer pays for the visa and the flight. Employment contract included. www.firma.de')).not.toContain('upfrontPayment');
    expect(ids('Мы оплачиваем визу и перелёт. Трудовой договор. www.firma.de')).not.toContain('upfrontPayment');
  });

  it('a high flag keeps the level high even with positives', () => {
    const r = checkOffer('Arbeitsvertrag garantiert. Bitte Vorauszahlung der Visa-Gebühr, Infos unter www.beispiel.de');
    expect(r.level).toBe('high');
    expect(r.score).toBeGreaterThanOrEqual(55);
  });

  it('several medium flags add up to medium or high', () => {
    const r = checkOffer('Only 3 places left, hurry up! No documents needed.');
    expect(['medium', 'high']).toContain(r.level);
  });

  it('is deterministic', () => {
    const t = 'Viza zəmanətli, ödəniş qabaqcadan';
    expect(checkOffer(t)).toEqual(checkOffer(t));
  });
});
