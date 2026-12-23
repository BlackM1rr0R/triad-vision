/**
 * "Almaniyada ilk həftə" (/first-week): the branching story. All six site languages, loaded per language (?lazy-copy).
 * Keys under firstWeek.*; scenes under firstWeek.scenes.<id> (ids and the right choices: lib/firstWeek/engine.ts).
 * General guidance only, never a legal promise: the page says so (note) and rules differ by state and city.
 * Placeholders: {{n}} / {{total}} scene counter, {{score}} / {{total}} result.
 */
interface SceneCopy {
  title: string;
  text: string;
  choices: Record<'a' | 'b' | 'c', { label: string; feedback: string }>;
}
interface Copy {
  heroTitle: string;
  heroSubtitle: string;
  start: string;
  sceneOf: string;
  pickOne: string;
  rightTitle: string;
  wrongTitle: string;
  tryAgain: string;
  next: string;
  finish: string;
  restart: string;
  back: string;
  endTitle: string;
  score: string;
  verdicts: { high: string; mid: string; low: string };
  share: string;
  shareText: string;
  copied: string;
  ctaJobs: string;
  ctaMatch: string;
  note: string;
  scenes: Record<'airport' | 'anmeldung' | 'bank' | 'work' | 'ticket' | 'doctor' | 'weekend', SceneCopy>;
}

const az: Copy = {
  heroTitle: 'Almaniyada ilk həftə',
  heroSubtitle: 'Hava limanından həftəsonuna qədər 7 səhnə. Hər yerdə doğru addımı seçin; səhv etsəniz, izahı oxuyub yenidən cəhd edin. Pulsuz, qeydiyyatsız.',
  start: 'Hekayəyə başla',
  sceneOf: 'Səhnə {{n}} / {{total}}',
  pickOne: 'Siz nə edərdiniz?',
  rightTitle: 'Düzgün!',
  wrongTitle: 'Tam belə deyil',
  tryAgain: 'Yenidən cəhd et',
  next: 'Növbəti səhnə',
  finish: 'Nəticəni gör',
  restart: 'Yenidən başla',
  back: 'Geri',
  endTitle: 'İlk həftə başa çatdı',
  score: 'İlk cəhdlə düzgün: {{score}} / {{total}}',
  verdicts: {
    high: 'Əla! İlk həftəyə yaxşı hazırsınız.',
    mid: 'Yaxşı start. Səhv etdiyiniz səhnələrə bir də baxın.',
    low: 'Narahat olmayın: məhz bunun üçün məşq edirik. Bir də cəhd edin.',
  },
  share: 'Paylaş',
  shareText: 'Almaniyada ilk həftəni məşq etdim: {{score}} / {{total}}. Siz də cəhd edin:',
  copied: 'Link köçürüldü',
  ctaJobs: 'Vakansiyalara bax',
  ctaMatch: 'Sizə uyğun işi tapın',
  note: 'Bu, ümumi məlumatdır, hüquqi məsləhət deyil. Qaydalar federal əyalətə və şəhərə görə fərqlənə bilər: həmişə rəsmi qurumdan və ya işəgötürəndən dəqiqləşdirin.',
  scenes: {
    airport: {
      title: 'Hava limanında',
      text: 'Frankfurtda yerə endiniz. Çantanızda iş müqaviləniz, pasportunuz, viza və ilk yaşayış ünvanınız var. Sənədləri necə daşıyırsınız?',
      choices: {
        a: { label: 'Hamısını baqaj çamadanına qoyuram', feedback: 'Baqaj gec gələ, itə və ya yoxlanıla bilər. Sənədlər sərhəddə və ilk günlərdə lazım olur.' },
        b: { label: 'Vacib sənədləri əl yükümdə saxlayıram', feedback: 'Düzgün. Pasport, viza, müqavilə və ünvan əl yükündə olsa, çamadan gecikəndə belə işləriniz dayanmır.' },
        c: { label: 'Köməyə gələn tanımadığa sənədləri verirəm', feedback: 'Heç vaxt sənədlərinizi tanımadığa verməyin. Köməyi yalnız işəgötürəndən və ya bildiyiniz təşkilatdan qəbul edin.' },
      },
    },
    anmeldung: {
      title: 'Vətəndaş xidmətində (Bürgeramt)',
      text: 'Yeni mənzilə köçdünüz. Almaniyada yaşayış ünvanı qeydiyyatdan keçməlidir (Anmeldung). Nə edirsiniz?',
      choices: {
        a: { label: 'Ev sahibindən təsdiq alıb, ilk iki həftə ərzində görüş vaxtı götürürəm', feedback: 'Düzgün. Adətən köçəndən sonra təxminən iki həftə ərzində qeydiyyat tələb olunur. Ev sahibinin təsdiqi (Wohnungsgeberbestätigung), pasport və ərizə formu lazım olur. Görüş vaxtını özünüz götürürsünüz: şəhərdən asılı olaraq onlayn və ya telefonla.' },
        b: { label: 'Yerləşib işə alışana qədər gözləyirəm', feedback: 'Qeydiyyatın son tarixi var. Ondan sonra bank hesabı, vergi və digər işlər də gecikə bilər.' },
        c: { label: 'Azərbaycan səfirliyində qeydiyyatdan keçirəm', feedback: 'Almaniyada yaşayış ünvanı Azərbaycan səfirliyində yox, yerli vətəndaş xidmətində qeydə alınır.' },
      },
    },
    bank: {
      title: 'Bankda',
      text: 'Maaşınız bank hesabına köçürüləcək. Cari hesab (Girokonto) açmaq istəyirsiniz.',
      choices: {
        a: { label: 'PİN və TAN kodlarını «kömək edən» adama verirəm', feedback: 'PİN və TAN kodlarını heç kimə verməyin: bank da sizdən heç vaxt bunu istəməz.' },
        b: { label: 'Hesab açmıram, maaşı nağd alıram', feedback: 'İşəgötürənlər adətən maaşı hesaba köçürür, icarə və digər ödənişlər də hesabdan edilir. Hesab lazımdır.' },
        c: { label: 'Aylıq ödənişləri müqayisə edib uyğun hesabı pasportla açıram', feedback: 'Düzgün. Aylıq haqqı, kartı və şərtləri müqayisə edin. Pasport və qeydiyyat arayışı (Meldebescheinigung) adətən istənir. IBAN-ı işəgötürənə verəcəksiniz.' },
      },
    },
    work: {
      title: 'İlk iş günü',
      text: 'Bu gün ilk iş gününüzdür. Başlama vaxtı səhər 7:00-dır.',
      choices: {
        a: { label: 'Bir az gec gəlirəm, Almaniyada bunu normal qarşılayırlar', feedback: 'Almaniyada vaxta əməl etmək vacibdir. Gec gəlmək pis təəssürat yaradır; gecikəcəksinizsə, əvvəlcədən xəbər verin.' },
        b: { label: '10 dəqiqə tez gəlib, istənilən sənədləri götürürəm və özümü təqdim edirəm', feedback: 'Düzgün. Tez gəlmək hörmət göstərir. İşəgötürənin istədiyi sənədləri (məsələn, pasport, IBAN) götürün. Anlamadıqda soruşmaq normaldır.' },
        c: { label: 'Başa düşmədikdə susuram ki, zəif görünməyim', feedback: 'Anlamadıqda soruşmaq zəiflik deyil, təhlükəsizlik üçün vacibdir. Almaniyada təkrar soruşmaq yaxşı qarşılanır.' },
      },
    },
    ticket: {
      title: 'Qatar stansiyasında',
      text: 'Hər gün qonşu şəhərdəki işinizə yerli qatarla gedəcəksiniz.',
      choices: {
        a: { label: 'Deutschlandticket alıram', feedback: 'Düzgün. Bu, aylıq abunədir: bütün Almaniyada yerli və regional nəqliyyatda keçərlidir (ICE və IC kimi uzaq məsafə qatarlarında yox). Aylıq ləğv edilə bilər. Qiyməti rəsmi saytdan yoxlayın.' },
        b: { label: 'Bilet almıram, nəzarət nadir olur', feedback: 'Biletsiz getsəniz, cərimə (adətən 60 avro) ola bilər. Nəzarət gözlənilmədən olur.' },
        c: { label: 'Deutschlandticket ICE-də də keçərlidir deyə düşünürəm', feedback: 'Deutschlandticket yalnız yerli və regional nəqliyyatda keçərlidir. ICE və IC üçün ayrıca bilet lazımdır.' },
      },
    },
    doctor: {
      title: 'Həkimdə',
      text: 'Səhər özünüzü pis hiss edirsiniz və iş günüdür.',
      choices: {
        a: { label: 'Sığorta almıram, pula qənaət edirəm', feedback: 'Almaniyada tibbi sığorta məcburidir. İşləyənlər adətən işəgötürən vasitəsilə dövlət sığortasına yazılır.' },
        b: { label: 'Evdə qalıram, heç kimə demirəm', feedback: 'İşə gələ bilmirsinizsə, həmin gün səhər işəgötürənə xəbər verin. Sonra həkimdən xəstəlik vərəqəsi lazım ola bilər.' },
        c: { label: 'İşəgötürənə zəng edirəm, sığorta kartımla həkimə yazılıram', feedback: 'Düzgün. Həmin gün işəgötürənə xəbər verin, sığorta kartını (eGK) götürüb həkimə gedin. Təcili hallarda 112, gecə və həftəsonu həkim üçün 116 117.' },
      },
    },
    weekend: {
      title: 'Həftəsonu',
      text: 'İlk həftəsonunuz gəldi. Evdə yemək yoxdur və mənzildə bir az təmir etmək istəyirsiniz.',
      choices: {
        a: { label: 'Bazar günü böyük ərzaq alış-verişi edəcəyəm', feedback: 'Almaniyada bazar günü mağazaların çoxu bağlıdır. Ərzağı şənbə günü alın.' },
        b: { label: 'Ərzağı şənbə alıram, bazar günü səs-küy salmıram', feedback: 'Düzgün. Bazar günü mağazaların çoxu bağlıdır, həm də bazar və axşam saatları sakitlik vaxtıdır.' },
        c: { label: 'Bazar günü divarı qazıram', feedback: 'Bazar günü və axşamlar səs-küylü iş qadağandır (Ruhezeit). Qonşularla problem və cərimə ola bilər.' },
      },
    },
  },
};

const de: Copy = {
  heroTitle: 'Die erste Woche in Deutschland',
  heroSubtitle: '7 Szenen vom Flughafen bis zum Wochenende. Wählen Sie jeweils den richtigen Schritt; bei einem Fehler lesen Sie die Erklärung und versuchen es erneut. Kostenlos, ohne Anmeldung.',
  start: 'Geschichte starten',
  sceneOf: 'Szene {{n}} / {{total}}',
  pickOne: 'Was würden Sie tun?',
  rightTitle: 'Richtig!',
  wrongTitle: 'Nicht ganz',
  tryAgain: 'Noch einmal versuchen',
  next: 'Nächste Szene',
  finish: 'Ergebnis ansehen',
  restart: 'Neu starten',
  back: 'Zurück',
  endTitle: 'Die erste Woche ist geschafft',
  score: 'Beim ersten Versuch richtig: {{score}} / {{total}}',
  verdicts: {
    high: 'Sehr gut! Sie sind gut auf die erste Woche vorbereitet.',
    mid: 'Guter Start. Schauen Sie sich die Szenen mit Fehlern noch einmal an.',
    low: 'Keine Sorge, dafür üben wir. Versuchen Sie es gleich noch einmal.',
  },
  share: 'Teilen',
  shareText: 'Ich habe die erste Woche in Deutschland geübt: {{score}} / {{total}}. Probieren Sie es auch:',
  copied: 'Link kopiert',
  ctaJobs: 'Stellenangebote ansehen',
  ctaMatch: 'Passenden Job finden',
  note: 'Das sind allgemeine Hinweise, keine Rechtsberatung. Regeln unterscheiden sich je nach Bundesland und Stadt: Fragen Sie im Zweifel bei der Behörde oder beim Arbeitgeber nach.',
  scenes: {
    airport: {
      title: 'Am Flughafen',
      text: 'Sie sind in Frankfurt gelandet. In Ihrer Tasche sind Arbeitsvertrag, Reisepass, Visum und die Adresse der ersten Unterkunft. Wie transportieren Sie die Papiere?',
      choices: {
        a: { label: 'Alles in den Aufgabekoffer', feedback: 'Der Koffer kann sich verspäten, verloren gehen oder kontrolliert werden. Die Papiere brauchen Sie an der Grenze und in den ersten Tagen.' },
        b: { label: 'Wichtige Papiere im Handgepäck behalten', feedback: 'Richtig. Mit Pass, Visum, Vertrag und Adresse im Handgepäck bleiben Sie handlungsfähig, auch wenn der Koffer später kommt.' },
        c: { label: 'Einem Fremden, der „helfen“ will, die Papiere geben', feedback: 'Geben Sie Ihre Papiere nie Fremden. Nehmen Sie Hilfe nur vom Arbeitgeber oder von Stellen an, die Sie kennen.' },
      },
    },
    anmeldung: {
      title: 'Im Bürgeramt',
      text: 'Sie sind in die neue Wohnung gezogen. In Deutschland muss der Wohnsitz angemeldet werden (Anmeldung). Was tun Sie?',
      choices: {
        a: { label: 'Bestätigung vom Vermieter holen und in den ersten zwei Wochen einen Termin machen', feedback: 'Richtig. Meist muss man sich etwa zwei Wochen nach dem Einzug anmelden. Gebraucht werden die Wohnungsgeberbestätigung, der Pass und das Anmeldeformular. Den Termin machen Sie selbst, je nach Stadt online oder telefonisch.' },
        b: { label: 'Erst warten, bis ich mich eingelebt habe', feedback: 'Die Anmeldung hat eine Frist. Auch Bankkonto, Steuern und anderes können sich sonst verzögern.' },
        c: { label: 'Mich bei der aserbaidschanischen Botschaft anmelden', feedback: 'Der Wohnsitz in Deutschland wird beim örtlichen Bürgeramt angemeldet, nicht bei der Botschaft.' },
      },
    },
    bank: {
      title: 'Bei der Bank',
      text: 'Ihr Lohn wird auf ein Bankkonto überwiesen. Sie möchten ein Girokonto eröffnen.',
      choices: {
        a: { label: 'PIN und TAN einem „Helfer“ geben', feedback: 'Geben Sie PIN und TAN niemals weiter. Auch die Bank fragt Sie nie danach.' },
        b: { label: 'Kein Konto eröffnen und den Lohn bar nehmen', feedback: 'Arbeitgeber überweisen den Lohn meist aufs Konto, auch Miete und andere Zahlungen laufen darüber. Sie brauchen ein Konto.' },
        c: { label: 'Gebühren vergleichen und mit dem Pass ein passendes Konto eröffnen', feedback: 'Richtig. Vergleichen Sie Monatsgebühr, Karte und Bedingungen. Meist werden Pass und Meldebescheinigung verlangt. Ihre IBAN geben Sie dem Arbeitgeber.' },
      },
    },
    work: {
      title: 'Der erste Arbeitstag',
      text: 'Heute ist Ihr erster Arbeitstag. Arbeitsbeginn ist um 7:00 Uhr.',
      choices: {
        a: { label: 'Etwas später kommen, das sieht man in Deutschland locker', feedback: 'Pünktlichkeit ist in Deutschland wichtig. Zu spät kommen wirkt schlecht; wenn Sie sich verspäten, melden Sie sich vorher.' },
        b: { label: '10 Minuten früher kommen, die verlangten Papiere mitbringen und mich vorstellen', feedback: 'Richtig. Früher kommen zeigt Respekt. Nehmen Sie mit, was der Arbeitgeber verlangt hat (z. B. Pass, IBAN). Nachfragen, wenn etwas unklar ist, ist völlig normal.' },
        c: { label: 'Schweigen, wenn ich etwas nicht verstehe, um nicht schwach zu wirken', feedback: 'Nachfragen ist keine Schwäche, sondern wichtig für die Sicherheit. In Deutschland wird es gern gesehen.' },
      },
    },
    ticket: {
      title: 'Am Bahnhof',
      text: 'Sie fahren jeden Tag mit der Regionalbahn zur Arbeit in die Nachbarstadt.',
      choices: {
        a: { label: 'Ein Deutschlandticket kaufen', feedback: 'Richtig. Es ist ein Monatsabo: gültig im Nahverkehr und Regionalverkehr in ganz Deutschland (nicht in ICE und IC). Es ist monatlich kündbar. Den Preis prüfen Sie auf der offiziellen Seite.' },
        b: { label: 'Kein Ticket kaufen, Kontrollen sind selten', feedback: 'Ohne Ticket droht ein erhöhtes Beförderungsentgelt (meist 60 Euro). Kontrollen kommen unangekündigt.' },
        c: { label: 'Annehmen, dass das Deutschlandticket auch im ICE gilt', feedback: 'Das Deutschlandticket gilt nur im Nah- und Regionalverkehr. Für ICE und IC brauchen Sie ein eigenes Ticket.' },
      },
    },
    doctor: {
      title: 'Beim Arzt',
      text: 'Sie fühlen sich morgens krank, und es ist ein Arbeitstag.',
      choices: {
        a: { label: 'Keine Versicherung abschließen, um Geld zu sparen', feedback: 'In Deutschland besteht Krankenversicherungspflicht. Arbeitnehmer werden meist über den Arbeitgeber in der gesetzlichen Krankenkasse angemeldet.' },
        b: { label: 'Zu Hause bleiben und niemandem etwas sagen', feedback: 'Können Sie nicht arbeiten, melden Sie sich am selben Morgen beim Arbeitgeber. Danach brauchen Sie eventuell eine Krankschreibung vom Arzt.' },
        c: { label: 'Den Arbeitgeber anrufen und mit der Gesundheitskarte zum Arzt gehen', feedback: 'Richtig. Melden Sie sich am selben Tag beim Arbeitgeber und nehmen Sie die Gesundheitskarte (eGK) mit. Notruf 112, ärztlicher Bereitschaftsdienst nachts und am Wochenende 116 117.' },
      },
    },
    weekend: {
      title: 'Das Wochenende',
      text: 'Das erste Wochenende ist da. Zu Hause gibt es nichts zu essen, und in der Wohnung wollen Sie etwas reparieren.',
      choices: {
        a: { label: 'Den großen Einkauf am Sonntag erledigen', feedback: 'Sonntags sind die meisten Geschäfte in Deutschland geschlossen. Kaufen Sie am Samstag ein.' },
        b: { label: 'Samstags einkaufen und sonntags leise sein', feedback: 'Richtig. Sonntags sind die meisten Läden zu, und sonntags sowie abends gelten Ruhezeiten.' },
        c: { label: 'Am Sonntag die Wand aufbohren', feedback: 'Lärmende Arbeiten sind sonntags und abends verboten (Ruhezeit). Das gibt Ärger mit den Nachbarn und kann ein Bußgeld kosten.' },
      },
    },
  },
};

const en: Copy = {
  heroTitle: 'Your first week in Germany',
  heroSubtitle: '7 scenes from the airport to the weekend. Pick the right step each time; if you get it wrong, read the explanation and try again. Free, no sign-up.',
  start: 'Start the story',
  sceneOf: 'Scene {{n}} / {{total}}',
  pickOne: 'What would you do?',
  rightTitle: 'Correct!',
  wrongTitle: 'Not quite',
  tryAgain: 'Try again',
  next: 'Next scene',
  finish: 'See the result',
  restart: 'Start over',
  back: 'Back',
  endTitle: 'First week done',
  score: 'Right on the first try: {{score}} / {{total}}',
  verdicts: {
    high: 'Excellent! You are well prepared for your first week.',
    mid: 'A good start. Take another look at the scenes you got wrong.',
    low: 'No worries, that is exactly what practice is for. Try again.',
  },
  share: 'Share',
  shareText: 'I practised my first week in Germany: {{score}} / {{total}}. Try it too:',
  copied: 'Link copied',
  ctaJobs: 'See open jobs',
  ctaMatch: 'Find the job that fits you',
  note: 'This is general guidance, not legal advice. Rules differ by state and city: when in doubt, check with the authority or your employer.',
  scenes: {
    airport: {
      title: 'At the airport',
      text: 'You landed in Frankfurt. Your bag holds your work contract, passport, visa and the address of your first accommodation. How do you carry the papers?',
      choices: {
        a: { label: 'Everything in the checked suitcase', feedback: 'A suitcase can arrive late, get lost or be inspected. You need the papers at the border and in the first days.' },
        b: { label: 'Keep the important papers in hand luggage', feedback: 'Correct. With passport, visa, contract and address in your hand luggage you can act even if the suitcase comes later.' },
        c: { label: 'Hand the papers to a stranger who offers to “help”', feedback: 'Never hand your papers to strangers. Accept help only from your employer or organisations you know.' },
      },
    },
    anmeldung: {
      title: 'At the citizens’ office (Bürgeramt)',
      text: 'You moved into your new flat. In Germany you must register your address (Anmeldung). What do you do?',
      choices: {
        a: { label: 'Get the landlord’s confirmation and book a visit within the first two weeks', feedback: 'Correct. You usually have to register about two weeks after moving in. You need the landlord’s confirmation (Wohnungsgeberbestätigung), your passport and the registration form. You make the appointment yourself, online or by phone depending on the city.' },
        b: { label: 'Wait until I have settled in', feedback: 'Registration has a deadline. A bank account, taxes and other things can also be delayed otherwise.' },
        c: { label: 'Register at the Azerbaijani embassy', feedback: 'Your address in Germany is registered at the local citizens’ office, not at the embassy.' },
      },
    },
    bank: {
      title: 'At the bank',
      text: 'Your pay will be transferred to a bank account. You want to open a current account (Girokonto).',
      choices: {
        a: { label: 'Give my PIN and TAN to a “helper”', feedback: 'Never share your PIN or TAN. A bank will never ask you for them either.' },
        b: { label: 'Skip the account and take my pay in cash', feedback: 'Employers usually transfer pay to an account, and rent and other payments go through it too. You need an account.' },
        c: { label: 'Compare fees and open a suitable account with my passport', feedback: 'Correct. Compare the monthly fee, card and terms. Banks usually ask for your passport and the registration certificate (Meldebescheinigung). You give your IBAN to your employer.' },
      },
    },
    work: {
      title: 'The first day at work',
      text: 'Today is your first day at work. Start time is 7:00.',
      choices: {
        a: { label: 'Arrive a bit late, Germans do not mind', feedback: 'Punctuality matters in Germany. Arriving late makes a poor impression; if you will be late, tell them beforehand.' },
        b: { label: 'Arrive 10 minutes early, bring the papers asked for and introduce myself', feedback: 'Correct. Arriving early shows respect. Bring what your employer asked for (for example passport, IBAN). Asking when something is unclear is perfectly normal.' },
        c: { label: 'Stay silent when I do not understand, so I do not look weak', feedback: 'Asking is not weakness, it matters for safety. In Germany people appreciate being asked.' },
      },
    },
    ticket: {
      title: 'At the station',
      text: 'Every day you will take the regional train to your job in the next town.',
      choices: {
        a: { label: 'Buy a Deutschlandticket', feedback: 'Correct. It is a monthly subscription valid on local and regional transport across Germany (not on ICE and IC trains). You can cancel it monthly. Check the price on the official site.' },
        b: { label: 'Not buy a ticket, checks are rare', feedback: 'Without a ticket you risk a fine (usually 60 euros). Checks come without warning.' },
        c: { label: 'Assume the Deutschlandticket is valid on the ICE too', feedback: 'The Deutschlandticket is valid only on local and regional transport. ICE and IC trains need their own ticket.' },
      },
    },
    doctor: {
      title: 'At the doctor’s',
      text: 'You feel ill in the morning, and it is a working day.',
      choices: {
        a: { label: 'Skip health insurance to save money', feedback: 'Health insurance is compulsory in Germany. Employees are usually registered with a public health insurer through their employer.' },
        b: { label: 'Stay home and tell nobody', feedback: 'If you cannot work, tell your employer the same morning. You may then need a sick note from the doctor.' },
        c: { label: 'Call my employer and see a doctor with my health insurance card', feedback: 'Correct. Tell your employer the same day and take your health insurance card (eGK). Emergency 112, doctor on call at night and weekends 116 117.' },
      },
    },
    weekend: {
      title: 'The weekend',
      text: 'Your first weekend is here. There is no food at home, and you want to do a small repair in the flat.',
      choices: {
        a: { label: 'Do the big grocery shop on Sunday', feedback: 'Most shops in Germany are closed on Sunday. Shop on Saturday.' },
        b: { label: 'Shop on Saturday and keep the noise down on Sunday', feedback: 'Correct. Most shops are closed on Sunday, and Sundays and evenings are quiet hours.' },
        c: { label: 'Drill into the wall on Sunday', feedback: 'Noisy work is not allowed on Sundays and in the evening (Ruhezeit). Expect trouble with the neighbours and possibly a fine.' },
      },
    },
  },
};

const ru: Copy = {
  heroTitle: 'Первая неделя в Германии',
  heroSubtitle: '7 сцен от аэропорта до выходных. Выбирайте правильный шаг; если ошибётесь, прочитайте пояснение и попробуйте снова. Бесплатно, без регистрации.',
  start: 'Начать историю',
  sceneOf: 'Сцена {{n}} / {{total}}',
  pickOne: 'Как вы поступите?',
  rightTitle: 'Верно!',
  wrongTitle: 'Не совсем',
  tryAgain: 'Попробовать снова',
  next: 'Следующая сцена',
  finish: 'Посмотреть результат',
  restart: 'Начать заново',
  back: 'Назад',
  endTitle: 'Первая неделя пройдена',
  score: 'С первой попытки верно: {{score}} / {{total}}',
  verdicts: {
    high: 'Отлично! Вы хорошо готовы к первой неделе.',
    mid: 'Хорошее начало. Посмотрите ещё раз сцены, где ошиблись.',
    low: 'Не волнуйтесь, для этого и нужна тренировка. Попробуйте ещё раз.',
  },
  share: 'Поделиться',
  shareText: 'Я потренировал первую неделю в Германии: {{score}} / {{total}}. Попробуйте и вы:',
  copied: 'Ссылка скопирована',
  ctaJobs: 'Смотреть вакансии',
  ctaMatch: 'Найти подходящую работу',
  note: 'Это общая информация, а не юридическая консультация. Правила различаются по федеральным землям и городам: в сомнениях уточняйте в ведомстве или у работодателя.',
  scenes: {
    airport: {
      title: 'В аэропорту',
      text: 'Вы приземлились во Франкфурте. В сумке трудовой договор, паспорт, виза и адрес первого жилья. Как вы везёте документы?',
      choices: {
        a: { label: 'Всё кладу в сданный в багаж чемодан', feedback: 'Чемодан может задержаться, потеряться или быть вскрыт. Документы нужны на границе и в первые дни.' },
        b: { label: 'Важные документы оставляю в ручной клади', feedback: 'Верно. Если паспорт, виза, договор и адрес в ручной клади, вы сможете действовать, даже если чемодан придёт позже.' },
        c: { label: 'Отдаю документы незнакомцу, который предлагает «помочь»', feedback: 'Никогда не отдавайте документы незнакомым людям. Принимайте помощь только от работодателя или известных вам организаций.' },
      },
    },
    anmeldung: {
      title: 'В городской службе (Bürgeramt)',
      text: 'Вы въехали в новую квартиру. В Германии нужно зарегистрировать место жительства (Anmeldung). Что вы делаете?',
      choices: {
        a: { label: 'Беру подтверждение у арендодателя и записываюсь в первые две недели', feedback: 'Верно. Обычно регистрироваться нужно примерно в течение двух недель после въезда. Понадобятся подтверждение арендодателя (Wohnungsgeberbestätigung), паспорт и бланк. Запись вы делаете сами, в зависимости от города онлайн или по телефону.' },
        b: { label: 'Жду, пока обустроюсь', feedback: 'У регистрации есть срок. Иначе могут затянуться банковский счёт, налоги и другое.' },
        c: { label: 'Регистрируюсь в посольстве Азербайджана', feedback: 'Место жительства в Германии регистрируют в местной городской службе, а не в посольстве.' },
      },
    },
    bank: {
      title: 'В банке',
      text: 'Зарплату переведут на банковский счёт. Вы хотите открыть текущий счёт (Girokonto).',
      choices: {
        a: { label: 'Отдаю PIN и TAN «помощнику»', feedback: 'Никому не сообщайте PIN и TAN. Банк тоже никогда их не спросит.' },
        b: { label: 'Не открываю счёт и беру зарплату наличными', feedback: 'Работодатели обычно переводят зарплату на счёт, аренда и другие платежи тоже идут через счёт. Счёт нужен.' },
        c: { label: 'Сравниваю тарифы и открываю подходящий счёт по паспорту', feedback: 'Верно. Сравните ежемесячную плату, карту и условия. Обычно просят паспорт и справку о регистрации (Meldebescheinigung). IBAN вы сообщите работодателю.' },
      },
    },
    work: {
      title: 'Первый рабочий день',
      text: 'Сегодня ваш первый рабочий день. Начало в 7:00.',
      choices: {
        a: { label: 'Прийти чуть позже, в Германии к этому спокойно относятся', feedback: 'В Германии важна пунктуальность. Опоздание производит плохое впечатление; если опаздываете, предупредите заранее.' },
        b: { label: 'Прийти на 10 минут раньше, взять запрошенные документы и представиться', feedback: 'Верно. Приход заранее выражает уважение. Возьмите то, что просил работодатель (например, паспорт, IBAN). Переспрашивать, если что-то неясно, совершенно нормально.' },
        c: { label: 'Молчать, если не понял, чтобы не выглядеть слабым', feedback: 'Переспросить не слабость, а вопрос безопасности. В Германии это приветствуют.' },
      },
    },
    ticket: {
      title: 'На вокзале',
      text: 'Каждый день вы будете ездить региональным поездом на работу в соседний город.',
      choices: {
        a: { label: 'Купить Deutschlandticket', feedback: 'Верно. Это месячная подписка, действует в местном и региональном транспорте по всей Германии (не в поездах ICE и IC). Её можно отменять помесячно. Цену проверьте на официальном сайте.' },
        b: { label: 'Не покупать билет, проверки редки', feedback: 'Без билета грозит штраф (обычно 60 евро). Проверки бывают внезапно.' },
        c: { label: 'Считать, что Deutschlandticket действует и в ICE', feedback: 'Deutschlandticket действует только в местном и региональном транспорте. Для ICE и IC нужен отдельный билет.' },
      },
    },
    doctor: {
      title: 'У врача',
      text: 'Утром вы плохо себя чувствуете, а день рабочий.',
      choices: {
        a: { label: 'Не оформлять страховку, чтобы сэкономить', feedback: 'В Германии медицинское страхование обязательно. Работников обычно оформляют в государственную страховую кассу через работодателя.' },
        b: { label: 'Остаться дома и никому не говорить', feedback: 'Если не можете работать, сообщите работодателю в то же утро. Потом может понадобиться больничный от врача.' },
        c: { label: 'Позвонить работодателю и пойти к врачу со страховой картой', feedback: 'Верно. Сообщите работодателю в тот же день и возьмите страховую карту (eGK). Экстренная служба 112, дежурный врач ночью и в выходные 116 117.' },
      },
    },
    weekend: {
      title: 'Выходные',
      text: 'Наступили первые выходные. Дома нет еды, а в квартире вы хотите что-то починить.',
      choices: {
        a: { label: 'Сделать большие покупки в воскресенье', feedback: 'В воскресенье большинство магазинов в Германии закрыто. Закупайтесь в субботу.' },
        b: { label: 'Закупиться в субботу и не шуметь в воскресенье', feedback: 'Верно. В воскресенье большинство магазинов закрыто, а воскресенье и вечер считаются часами тишины.' },
        c: { label: 'Сверлить стену в воскресенье', feedback: 'Шумные работы в воскресенье и вечером запрещены (Ruhezeit). Возможны проблемы с соседями и штраф.' },
      },
    },
  },
};

const tr: Copy = {
  heroTitle: 'Almanya’da ilk hafta',
  heroSubtitle: 'Havalimanından hafta sonuna 7 sahne. Her seferinde doğru adımı seç; yanlışsa açıklamayı oku ve tekrar dene. Ücretsiz, kayıtsız.',
  start: 'Hikâyeye başla',
  sceneOf: 'Sahne {{n}} / {{total}}',
  pickOne: 'Sen ne yapardın?',
  rightTitle: 'Doğru!',
  wrongTitle: 'Tam öyle değil',
  tryAgain: 'Tekrar dene',
  next: 'Sonraki sahne',
  finish: 'Sonucu gör',
  restart: 'Baştan başla',
  back: 'Geri',
  endTitle: 'İlk hafta bitti',
  score: 'İlk denemede doğru: {{score}} / {{total}}',
  verdicts: {
    high: 'Harika! İlk haftaya iyi hazırsın.',
    mid: 'İyi bir başlangıç. Yanlış yaptığın sahnelere bir daha bak.',
    low: 'Endişelenme, alıştırma tam da bunun için. Tekrar dene.',
  },
  share: 'Paylaş',
  shareText: 'Almanya’daki ilk haftayı denedim: {{score}} / {{total}}. Sen de dene:',
  copied: 'Bağlantı kopyalandı',
  ctaJobs: 'Açık ilanlara bak',
  ctaMatch: 'Sana uygun işi bul',
  note: 'Bu genel bilgidir, hukuki danışmanlık değildir. Kurallar eyalete ve şehre göre değişir: emin değilsen ilgili kuruma veya işverene sor.',
  scenes: {
    airport: {
      title: 'Havalimanında',
      text: 'Frankfurt’a indin. Çantanda iş sözleşmen, pasaportun, vizen ve ilk kalacağın yerin adresi var. Belgeleri nasıl taşırsın?',
      choices: {
        a: { label: 'Hepsini bavula koyarım', feedback: 'Bavul geç gelebilir, kaybolabilir veya açılıp bakılabilir. Belgeler sınırda ve ilk günlerde lazım.' },
        b: { label: 'Önemli belgeleri el bagajında tutarım', feedback: 'Doğru. Pasaport, vize, sözleşme ve adres el bagajındaysa bavul geç gelse bile işin durmaz.' },
        c: { label: '«Yardım eden» bir yabancıya belgeleri veririm', feedback: 'Belgelerini asla yabancılara verme. Yardımı yalnızca işverenden veya tanıdığın kuruluşlardan kabul et.' },
      },
    },
    anmeldung: {
      title: 'Vatandaş hizmetlerinde (Bürgeramt)',
      text: 'Yeni eve taşındın. Almanya’da ikamet adresi kaydedilmelidir (Anmeldung). Ne yaparsın?',
      choices: {
        a: { label: 'Ev sahibinden onay alır, ilk iki hafta içinde randevu alırım', feedback: 'Doğru. Genellikle taşındıktan yaklaşık iki hafta içinde kayıt gerekir. Ev sahibi onayı (Wohnungsgeberbestätigung), pasaport ve form lazım. Randevuyu kendin alırsın; şehre göre internetten veya telefonla.' },
        b: { label: 'Yerleşene kadar beklerim', feedback: 'Kaydın bir süresi var. Aksi halde banka hesabı, vergi ve başka işler de gecikebilir.' },
        c: { label: 'Azerbaycan büyükelçiliğinde kayıt yaptırırım', feedback: 'Almanya’daki ikamet adresi büyükelçilikte değil, yerel vatandaş hizmetlerinde kaydedilir.' },
      },
    },
    bank: {
      title: 'Bankada',
      text: 'Maaşın banka hesabına yatacak. Vadesiz hesap (Girokonto) açmak istiyorsun.',
      choices: {
        a: { label: 'PIN ve TAN’ı «yardım eden» birine veririm', feedback: 'PIN ve TAN’ı kimseyle paylaşma. Banka da bunları asla istemez.' },
        b: { label: 'Hesap açmam, maaşı nakit alırım', feedback: 'İşverenler maaşı genelde hesaba yatırır, kira ve diğer ödemeler de hesaptan yapılır. Hesap gerekli.' },
        c: { label: 'Ücretleri karşılaştırır, pasaportla uygun hesabı açarım', feedback: 'Doğru. Aylık ücreti, kartı ve şartları karşılaştır. Genelde pasaport ve kayıt belgesi (Meldebescheinigung) istenir. IBAN’ını işverene verirsin.' },
      },
    },
    work: {
      title: 'İşte ilk gün',
      text: 'Bugün işte ilk günün. Başlama saati 7:00.',
      choices: {
        a: { label: 'Biraz geç giderim, Almanlar pek takmaz', feedback: 'Almanya’da dakiklik önemlidir. Geç gelmek kötü izlenim bırakır; geç kalacaksan önceden haber ver.' },
        b: { label: '10 dakika erken gider, istenen belgeleri götürür, kendimi tanıtırım', feedback: 'Doğru. Erken gelmek saygı gösterir. İşverenin istediklerini (örneğin pasaport, IBAN) götür. Anlamadığında sormak çok normaldir.' },
        c: { label: 'Anlamadığımda zayıf görünmemek için susarım', feedback: 'Sormak zayıflık değil, güvenlik için önemlidir. Almanya’da sorulması hoş karşılanır.' },
      },
    },
    ticket: {
      title: 'Garda',
      text: 'Her gün yakın şehirdeki işine bölgesel trenle gideceksin.',
      choices: {
        a: { label: 'Deutschlandticket alırım', feedback: 'Doğru. Aylık bir aboneliktir: Almanya genelinde yerel ve bölgesel ulaşımda geçerlidir (ICE ve IC trenlerinde değil). Aylık iptal edilebilir. Fiyatı resmi siteden kontrol et.' },
        b: { label: 'Bilet almam, denetim nadirdir', feedback: 'Biletsiz yolculukta ceza (genelde 60 euro) çıkabilir. Denetim habersiz gelir.' },
        c: { label: 'Deutschlandticket’in ICE’de de geçerli olduğunu sanırım', feedback: 'Deutschlandticket yalnızca yerel ve bölgesel ulaşımda geçerlidir. ICE ve IC için ayrı bilet gerekir.' },
      },
    },
    doctor: {
      title: 'Doktorda',
      text: 'Sabah kendini hasta hissediyorsun ve bugün çalışma günü.',
      choices: {
        a: { label: 'Para biriktirmek için sigorta yaptırmam', feedback: 'Almanya’da sağlık sigortası zorunludur. Çalışanlar genelde işveren aracılığıyla devlet sağlık sigortasına kaydedilir.' },
        b: { label: 'Evde kalır, kimseye söylemem', feedback: 'Çalışamıyorsan aynı sabah işverene haber ver. Sonra doktordan rapor gerekebilir.' },
        c: { label: 'İşvereni arar, sağlık kartımla doktora giderim', feedback: 'Doğru. Aynı gün işverene haber ver, sağlık kartını (eGK) al. Acil durum 112, gece ve hafta sonu nöbetçi doktor 116 117.' },
      },
    },
    weekend: {
      title: 'Hafta sonu',
      text: 'İlk hafta sonu geldi. Evde yiyecek yok, eve de küçük bir tamir yapmak istiyorsun.',
      choices: {
        a: { label: 'Büyük alışverişi pazar günü yaparım', feedback: 'Almanya’da pazar günü mağazaların çoğu kapalıdır. Alışverişi cumartesi yap.' },
        b: { label: 'Cumartesi alışveriş yapar, pazar sessiz olurum', feedback: 'Doğru. Pazar günü mağazaların çoğu kapalıdır; pazar ve akşam saatleri sessizlik saatidir.' },
        c: { label: 'Pazar günü duvarı delerim', feedback: 'Pazar günü ve akşamları gürültülü iş yasaktır (Ruhezeit). Komşularla sorun ve para cezası çıkabilir.' },
      },
    },
  },
};

const uk: Copy = {
  heroTitle: 'Перший тиждень у Німеччині',
  heroSubtitle: '7 сцен від аеропорту до вихідних. Щоразу обирайте правильний крок; якщо помилитеся, прочитайте пояснення й спробуйте знову. Безкоштовно, без реєстрації.',
  start: 'Почати історію',
  sceneOf: 'Сцена {{n}} / {{total}}',
  pickOne: 'Як ви вчините?',
  rightTitle: 'Вірно!',
  wrongTitle: 'Не зовсім',
  tryAgain: 'Спробувати знову',
  next: 'Наступна сцена',
  finish: 'Переглянути результат',
  restart: 'Почати спочатку',
  back: 'Назад',
  endTitle: 'Перший тиждень пройдено',
  score: 'З першої спроби вірно: {{score}} / {{total}}',
  verdicts: {
    high: 'Чудово! Ви добре готові до першого тижня.',
    mid: 'Гарний початок. Перегляньте ще раз сцени, де помилилися.',
    low: 'Не хвилюйтеся, для цього й потрібне тренування. Спробуйте ще раз.',
  },
  share: 'Поділитися',
  shareText: 'Я потренував перший тиждень у Німеччині: {{score}} / {{total}}. Спробуйте й ви:',
  copied: 'Посилання скопійовано',
  ctaJobs: 'Дивитися вакансії',
  ctaMatch: 'Знайти відповідну роботу',
  note: 'Це загальна інформація, а не юридична консультація. Правила різняться залежно від федеральної землі та міста: у сумнівах уточнюйте у відомстві чи роботодавця.',
  scenes: {
    airport: {
      title: 'В аеропорту',
      text: 'Ви приземлилися у Франкфурті. У сумці трудовий договір, паспорт, віза й адреса першого житла. Як ви везете документи?',
      choices: {
        a: { label: 'Усе кладу в зданий у багаж чемодан', feedback: 'Чемодан може затриматися, загубитися або його можуть оглянути. Документи потрібні на кордоні й у перші дні.' },
        b: { label: 'Важливі документи залишаю в ручній поклажі', feedback: 'Вірно. Якщо паспорт, віза, договір і адреса в ручній поклажі, ви зможете діяти, навіть якщо чемодан прибуде пізніше.' },
        c: { label: 'Віддаю документи незнайомцю, який пропонує «допомогти»', feedback: 'Ніколи не віддавайте документи незнайомим людям. Приймайте допомогу лише від роботодавця або відомих вам організацій.' },
      },
    },
    anmeldung: {
      title: 'У міській службі (Bürgeramt)',
      text: 'Ви заселилися в нову квартиру. У Німеччині потрібно зареєструвати місце проживання (Anmeldung). Що ви робите?',
      choices: {
        a: { label: 'Беру підтвердження в орендодавця й записуюся в перші два тижні', feedback: 'Вірно. Зазвичай реєструватися потрібно приблизно протягом двох тижнів після заселення. Потрібні підтвердження орендодавця (Wohnungsgeberbestätigung), паспорт і бланк. Запис ви робите самі, залежно від міста онлайн або телефоном.' },
        b: { label: 'Чекаю, поки обживуся', feedback: 'У реєстрації є строк. Інакше можуть затягнутися банківський рахунок, податки та інше.' },
        c: { label: 'Реєструюся в посольстві Азербайджану', feedback: 'Місце проживання в Німеччині реєструють у місцевій міській службі, а не в посольстві.' },
      },
    },
    bank: {
      title: 'У банку',
      text: 'Зарплату переказуватимуть на банківський рахунок. Ви хочете відкрити поточний рахунок (Girokonto).',
      choices: {
        a: { label: 'Віддаю PIN і TAN «помічнику»', feedback: 'Нікому не повідомляйте PIN і TAN. Банк теж ніколи їх не запитує.' },
        b: { label: 'Не відкриваю рахунок і беру зарплату готівкою', feedback: 'Роботодавці зазвичай переказують зарплату на рахунок, оренда й інші платежі теж ідуть через рахунок. Рахунок потрібен.' },
        c: { label: 'Порівнюю тарифи й відкриваю відповідний рахунок за паспортом', feedback: 'Вірно. Порівняйте щомісячну плату, картку й умови. Зазвичай просять паспорт і довідку про реєстрацію (Meldebescheinigung). IBAN ви повідомите роботодавцю.' },
      },
    },
    work: {
      title: 'Перший робочий день',
      text: 'Сьогодні ваш перший робочий день. Початок о 7:00.',
      choices: {
        a: { label: 'Прийти трохи пізніше, у Німеччині до цього ставляться спокійно', feedback: 'У Німеччині важлива пунктуальність. Запізнення справляє погане враження; якщо спізнюєтеся, попередьте заздалегідь.' },
        b: { label: 'Прийти на 10 хвилин раніше, взяти запитані документи й представитися', feedback: 'Вірно. Прихід завчасу виражає повагу. Візьміть те, що просив роботодавець (наприклад, паспорт, IBAN). Перепитувати, якщо щось неясно, цілком нормально.' },
        c: { label: 'Мовчати, якщо не зрозумів, щоб не виглядати слабким', feedback: 'Перепитати не слабкість, а питання безпеки. У Німеччині це вітають.' },
      },
    },
    ticket: {
      title: 'На вокзалі',
      text: 'Щодня ви їздитимете регіональним потягом на роботу в сусіднє місто.',
      choices: {
        a: { label: 'Купити Deutschlandticket', feedback: 'Вірно. Це місячна підписка, діє в місцевому й регіональному транспорті по всій Німеччині (не в потягах ICE та IC). Її можна скасовувати щомісяця. Ціну перевірте на офіційному сайті.' },
        b: { label: 'Не купувати квиток, перевірки рідкісні', feedback: 'Без квитка загрожує штраф (зазвичай 60 євро). Перевірки бувають зненацька.' },
        c: { label: 'Вважати, що Deutschlandticket діє й в ICE', feedback: 'Deutschlandticket діє лише в місцевому й регіональному транспорті. Для ICE та IC потрібен окремий квиток.' },
      },
    },
    doctor: {
      title: 'У лікаря',
      text: 'Вранці ви почуваєтеся погано, а день робочий.',
      choices: {
        a: { label: 'Не оформлювати страховку, щоб заощадити', feedback: 'У Німеччині медичне страхування обов’язкове. Працівників зазвичай оформлюють до державної страхової каси через роботодавця.' },
        b: { label: 'Залишитися вдома й нікому не казати', feedback: 'Якщо не можете працювати, повідомте роботодавця того ж ранку. Потім може знадобитися лікарняний від лікаря.' },
        c: { label: 'Зателефонувати роботодавцю й піти до лікаря зі страховою карткою', feedback: 'Вірно. Повідомте роботодавця того ж дня й візьміть страхову картку (eGK). Екстрена служба 112, черговий лікар уночі та на вихідних 116 117.' },
      },
    },
    weekend: {
      title: 'Вихідні',
      text: 'Настали перші вихідні. Вдома немає їжі, а в квартирі ви хочете щось полагодити.',
      choices: {
        a: { label: 'Зробити великі покупки в неділю', feedback: 'У неділю більшість магазинів у Німеччині зачинена. Закуповуйтеся в суботу.' },
        b: { label: 'Закупитися в суботу й не шуміти в неділю', feedback: 'Вірно. У неділю більшість магазинів зачинена, а неділя та вечір вважаються часом тиші.' },
        c: { label: 'Свердлити стіну в неділю', feedback: 'Шумні роботи в неділю та ввечері заборонені (Ruhezeit). Можливі проблеми із сусідами та штраф.' },
      },
    },
  },
};

export const pagesFirstWeek = { az: { firstWeek: az }, de: { firstWeek: de }, en: { firstWeek: en }, ru: { firstWeek: ru }, tr: { firstWeek: tr }, uk: { firstWeek: uk } };
