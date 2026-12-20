// German course A1 -> A2 for the client cabinet. Static content, no server data. Quiz questions are derived
// deterministically from the lessons of the unit (no randomness: same questions on server and client).

export type CourseLang = 'az' | 'de' | 'en' | 'ru';
export type Level = 'A1' | 'A2';
export type Text4 = Record<CourseLang, string>;

export type CourseItem = { de: string; az: string; en: string; ru: string };
export type Lesson = { id: string; kind: 'vocab' | 'phrases'; title: Text4; items: CourseItem[] };
export type QuizQuestion = {
  id: string;
  /** Shown text: the German item (forward) or its translation per UI language (reverse). */
  prompt: Text4;
  /** One option list per UI language; the correct option has the same index in every language. */
  options: Record<CourseLang, string[]>;
  correct: number;
};
export type Unit = { id: string; level: Level; title: Text4; lessons: Lesson[]; quiz: QuizQuestion[] };

type Row = [de: string, az: string, en: string, ru: string];
const toItems = (rows: Row[]): CourseItem[] => rows.map(([de, az, en, ru]) => ({ de, az, en, ru }));
const t4 = (az: string, de: string, en: string, ru: string): Text4 => ({ az, de, en, ru });

const V = t4('Sözlər', 'Wörter', 'Words', 'Слова');
const P = t4('Faydalı ifadələr', 'Nützliche Sätze', 'Useful phrases', 'Полезные фразы');

const lesson = (id: string, kind: Lesson['kind'], title: Text4, rows: Row[]): Lesson => ({ id, kind, title, items: toItems(rows) });

const LANGS: CourseLang[] = ['az', 'de', 'en', 'ru'];

/** 7 questions per unit: German -> meaning and meaning -> German, alternating. Deterministic. */
export const buildQuiz = (unitId: string, lessons: Lesson[], count = 7): QuizQuestion[] => {
  const pool = lessons.flatMap((l) => l.items);
  const n = pool.length;
  const step = Math.max(1, Math.floor(n / count));
  const out: QuizQuestion[] = [];
  for (let q = 0; q < count; q++) {
    const idx = (q * step) % n;
    const item = pool[idx]!;
    const reverse = q % 2 === 1;
    const others: CourseItem[] = [];
    for (let k = 1; others.length < 3 && k < n * 2; k++) {
      const cand = pool[(idx + k * 3 + q) % n]!;
      if (cand.de !== item.de && !others.includes(cand)) others.push(cand);
    }
    for (let k = 1; others.length < 3 && k < n; k++) {
      const cand = pool[(idx + k) % n]!;
      if (cand.de !== item.de && !others.includes(cand)) others.push(cand);
    }
    const correct = q % 4;
    const ordered = [...others];
    ordered.splice(correct, 0, item);
    const options = {} as Record<CourseLang, string[]>;
    for (const l of LANGS) options[l] = ordered.map((o) => (reverse ? o.de : o[l]));
    const prompt = {} as Text4;
    for (const l of LANGS) prompt[l] = reverse ? item[l] : item.de;
    out.push({ id: `${unitId}-q${q + 1}`, prompt, options, correct });
  }
  return out;
};

const unit = (id: string, level: Level, title: Text4, lessons: Lesson[]): Unit => ({ id, level, title, lessons, quiz: buildQuiz(id, lessons) });

export const GERMAN_UNITS: Unit[] = [
  unit('greetings', 'A1', t4('Salamlaşma və özünü təqdim', 'Begrüßung und Vorstellung', 'Greetings and introducing yourself', 'Приветствие и знакомство'), [
    lesson('words', 'vocab', V, [
      ['Hallo', 'Salam', 'Hello', 'Привет'],
      ['Guten Morgen', 'Sabahınız xeyir', 'Good morning', 'Доброе утро'],
      ['Guten Tag', 'Günortanız xeyir', 'Good day', 'Добрый день'],
      ['Guten Abend', 'Axşamınız xeyir', 'Good evening', 'Добрый вечер'],
      ['Auf Wiedersehen', 'Sağ olun, görüşənədək', 'Goodbye', 'До свидания'],
      ['Tschüss', 'Hələlik', 'Bye', 'Пока'],
      ['Bitte', 'Buyurun / Xahiş edirəm', 'Please / You are welcome', 'Пожалуйста'],
      ['Danke', 'Təşəkkür edirəm', 'Thank you', 'Спасибо'],
      ['Entschuldigung', 'Bağışlayın', 'Excuse me / Sorry', 'Извините'],
      ['der Name', 'ad', 'the name', 'имя'],
    ]),
    lesson('intro', 'phrases', P, [
      ['Ich heiße Elnur.', 'Mənim adım Elnurdur.', 'My name is Elnur.', 'Меня зовут Эльнур.'],
      ['Wie heißen Sie?', 'Adınız nədir?', 'What is your name?', 'Как вас зовут?'],
      ['Ich komme aus Aserbaidschan.', 'Mən Azərbaycandanam.', 'I come from Azerbaijan.', 'Я из Азербайджана.'],
      ['Woher kommen Sie?', 'Siz haradansınız?', 'Where are you from?', 'Откуда вы?'],
      ['Ich bin 28 Jahre alt.', 'Mən 28 yaşındayam.', 'I am 28 years old.', 'Мне 28 лет.'],
      ['Ich spreche ein bisschen Deutsch.', 'Mən az-az almanca danışıram.', 'I speak a little German.', 'Я немного говорю по-немецки.'],
      ['Freut mich!', 'Tanış olduğumuza şadam!', 'Nice to meet you!', 'Очень приятно!'],
      ['Wie geht es Ihnen?', 'Necəsiniz?', 'How are you?', 'Как у вас дела?'],
      ['Gut, danke. Und Ihnen?', 'Yaxşıyam, sağ olun. Siz necəsiniz?', 'Fine, thank you. And you?', 'Хорошо, спасибо. А у вас?'],
    ]),
  ]),
  unit('numbers-time', 'A1', t4('Rəqəmlər, saat və tarix', 'Zahlen, Uhrzeit und Datum', 'Numbers, time and dates', 'Числа, время и даты'), [
    lesson('numbers', 'vocab', V, [
      ['eins', 'bir', 'one', 'один'],
      ['zwei', 'iki', 'two', 'два'],
      ['drei', 'üç', 'three', 'три'],
      ['vier', 'dörd', 'four', 'четыре'],
      ['fünf', 'beş', 'five', 'пять'],
      ['zehn', 'on', 'ten', 'десять'],
      ['zwanzig', 'iyirmi', 'twenty', 'двадцать'],
      ['hundert', 'yüz', 'one hundred', 'сто'],
      ['tausend', 'min', 'one thousand', 'тысяча'],
      ['null', 'sıfır', 'zero', 'ноль'],
    ]),
    lesson('time', 'phrases', P, [
      ['Wie spät ist es?', 'Saat neçədir?', 'What time is it?', 'Который час?'],
      ['Es ist acht Uhr.', 'Saat səkkizdir.', "It is eight o'clock.", 'Сейчас восемь часов.'],
      ['Es ist halb neun.', 'Saat səkkiz yarımdır.', 'It is half past eight.', 'Сейчас половина девятого.'],
      ['Um wie viel Uhr?', 'Saat neçədə?', 'At what time?', 'Во сколько?'],
      ['Heute ist Montag.', 'Bu gün bazar ertəsidir.', 'Today is Monday.', 'Сегодня понедельник.'],
      ['Morgen habe ich frei.', 'Sabah istirahət günümdür.', 'Tomorrow I am off.', 'Завтра у меня выходной.'],
      ['Der Termin ist am 5. März.', 'Görüş martın 5-dədir.', 'The appointment is on 5 March.', 'Встреча назначена на 5 марта.'],
      ['Ich komme um 7 Uhr.', 'Mən saat 7-də gələcəyəm.', "I will come at 7 o'clock.", 'Я приду в 7 часов.'],
      ['das Wochenende', 'həftə sonu', 'the weekend', 'выходные'],
    ]),
  ]),
  unit('at-work', 'A1', t4('İş yerində', 'Am Arbeitsplatz', 'At work', 'На работе'), [
    lesson('workplace', 'vocab', V, [
      ['die Arbeit', 'iş', 'the work', 'работа'],
      ['der Chef / die Chefin', 'rəis', 'the boss', 'начальник'],
      ['der Kollege / die Kollegin', 'iş yoldaşı', 'the colleague', 'коллега'],
      ['die Schicht', 'növbə', 'the shift', 'смена'],
      ['der Feierabend', 'iş günün sonu', 'end of the working day', 'конец рабочего дня'],
      ['das Werkzeug', 'alət', 'the tool', 'инструмент'],
      ['die Pause', 'fasilə', 'the break', 'перерыв'],
      ['der Lohn / das Gehalt', 'maaş', 'the pay / salary', 'зарплата'],
      ['der Urlaub', 'məzuniyyət', 'the holiday / leave', 'отпуск'],
      ['die Arbeitskleidung', 'iş geyimi', 'the work clothes', 'рабочая одежда'],
    ]),
    lesson('safety', 'phrases', P, [
      ['Achtung!', 'Diqqət!', 'Attention!', 'Внимание!'],
      ['Vorsicht, rutschig!', 'Ehtiyatlı olun, sürüşkəndir!', 'Careful, it is slippery!', 'Осторожно, скользко!'],
      ['Bitte Helm tragen.', 'Zəhmət olmasa, kaska taxın.', 'Please wear a helmet.', 'Пожалуйста, носите каску.'],
      ['Ich habe das nicht verstanden.', 'Mən bunu başa düşmədim.', 'I did not understand that.', 'Я этого не понял.'],
      ['Können Sie das bitte wiederholen?', 'Zəhmət olmasa, təkrar edə bilərsiniz?', 'Can you repeat that, please?', 'Можете повторить, пожалуйста?'],
      ['Wo ist der Notausgang?', 'Təcili çıxış haradadır?', 'Where is the emergency exit?', 'Где аварийный выход?'],
      ['Ich brauche Hilfe.', 'Mənə kömək lazımdır.', 'I need help.', 'Мне нужна помощь.'],
      ['Ich bin verletzt.', 'Mən yaralanmışam.', 'I am injured.', 'Я ранен.'],
      ['Rufen Sie bitte einen Krankenwagen!', 'Zəhmət olmasa, təcili yardım çağırın!', 'Please call an ambulance!', 'Вызовите, пожалуйста, скорую помощь!'],
    ]),
  ]),
  unit('doctor', 'A1', t4('Həkimdə və aptekdə', 'Beim Arzt und in der Apotheke', 'At the doctor and the pharmacy', 'У врача и в аптеке'), [
    lesson('body', 'vocab', V, [
      ['der Arzt / die Ärztin', 'həkim', 'the doctor', 'врач'],
      ['der Kopf', 'baş', 'the head', 'голова'],
      ['der Rücken', 'bel / kürək', 'the back', 'спина'],
      ['der Bauch', 'qarın', 'the stomach', 'живот'],
      ['das Fieber', 'hərarət', 'the fever', 'температура'],
      ['die Schmerzen', 'ağrı', 'the pain', 'боль'],
      ['die Tablette', 'həb', 'the tablet', 'таблетка'],
      ['das Rezept', 'resept', 'the prescription', 'рецепт'],
      ['die Krankenkasse', 'səhiyyə sığortası şirkəti', 'the health insurance', 'больничная касса'],
      ['krank', 'xəstə', 'ill', 'больной'],
    ]),
    lesson('visit', 'phrases', P, [
      ['Ich brauche einen Arzttermin.', 'Mənə həkim görüşü lazımdır.', "I need a doctor's appointment.", 'Мне нужен приём у врача.'],
      ['Ich habe Kopfschmerzen.', 'Başım ağrıyır.', 'I have a headache.', 'У меня болит голова.'],
      ['Mir tut der Rücken weh.', 'Belim ağrıyır.', 'My back hurts.', 'У меня болит спина.'],
      ['Seit zwei Tagen habe ich Fieber.', 'İki gündür hərarətim var.', 'I have had a fever for two days.', 'Уже два дня у меня температура.'],
      ['Ich bin allergisch gegen Penicillin.', 'Mənim penisilinə allergiyam var.', 'I am allergic to penicillin.', 'У меня аллергия на пенициллин.'],
      ['Wie oft muss ich die Tabletten nehmen?', 'Həbləri gündə neçə dəfə qəbul etməliyəm?', 'How often must I take the tablets?', 'Как часто нужно принимать таблетки?'],
      ['Ich brauche eine Krankmeldung.', 'Mənə xəstəlik vərəqəsi lazımdır.', 'I need a sick note.', 'Мне нужен больничный.'],
      ['Haben Sie etwas gegen Husten?', 'Öskürək üçün nəyinizsə var?', 'Do you have something for a cough?', 'Есть ли у вас что-нибудь от кашля?'],
      ['Hier ist meine Versichertenkarte.', 'Budur sığorta kartım.', 'Here is my insurance card.', 'Вот моя страховая карта.'],
    ]),
  ]),
  unit('shopping', 'A1', t4('Alış-veriş və pul', 'Einkaufen und Geld', 'Shopping and money', 'Покупки и деньги'), [
    lesson('shop-words', 'vocab', V, [
      ['das Geld', 'pul', 'the money', 'деньги'],
      ['der Euro', 'avro', 'the euro', 'евро'],
      ['bar', 'nağd', 'cash', 'наличными'],
      ['die Karte', 'kart', 'the card', 'карта'],
      ['die Quittung', 'çek', 'the receipt', 'чек'],
      ['billig', 'ucuz', 'cheap', 'дешёвый'],
      ['teuer', 'bahalı', 'expensive', 'дорогой'],
      ['das Brot', 'çörək', 'the bread', 'хлеб'],
      ['die Milch', 'süd', 'the milk', 'молоко'],
      ['das Konto', 'bank hesabı', 'the bank account', 'банковский счёт'],
    ]),
    lesson('shop-phrases', 'phrases', P, [
      ['Was kostet das?', 'Bu neçəyədir?', 'How much is this?', 'Сколько это стоит?'],
      ['Ich möchte das hier.', 'Mən bunu istəyirəm.', 'I would like this one.', 'Я хочу вот это.'],
      ['Haben Sie das in Größe M?', 'Bu M ölçüsündə var?', 'Do you have this in size M?', 'Есть ли это в размере M?'],
      ['Kann ich mit Karte zahlen?', 'Kartla ödəyə bilərəm?', 'Can I pay by card?', 'Могу ли я заплатить картой?'],
      ['Ich zahle bar.', 'Mən nağd ödəyirəm.', 'I will pay in cash.', 'Я заплачу наличными.'],
      ['Die Quittung, bitte.', 'Çeki verin, zəhmət olmasa.', 'The receipt, please.', 'Чек, пожалуйста.'],
      ['Ich möchte ein Konto eröffnen.', 'Mən bank hesabı açmaq istəyirəm.', 'I would like to open an account.', 'Я хочу открыть счёт.'],
      ['Wo ist der Geldautomat?', 'Bankomat haradadır?', 'Where is the cash machine?', 'Где банкомат?'],
      ['Das ist zu teuer.', 'Bu çox bahadır.', 'That is too expensive.', 'Это слишком дорого.'],
    ]),
  ]),
  unit('housing', 'A1', t4('Mənzil və Anmeldung', 'Wohnen und Anmeldung', 'Housing and Anmeldung', 'Жильё и Anmeldung'), [
    lesson('house-words', 'vocab', V, [
      ['die Wohnung', 'mənzil', 'the flat', 'квартира'],
      ['das Zimmer', 'otaq', 'the room', 'комната'],
      ['die Miete', 'kirayə haqqı', 'the rent', 'арендная плата'],
      ['der Vermieter', 'ev sahibi', 'the landlord', 'арендодатель'],
      ['der Mietvertrag', 'icarə müqaviləsi', 'the rental contract', 'договор аренды'],
      ['die Kaution', 'girov (depozit)', 'the deposit', 'залог'],
      ['die Nebenkosten', 'əlavə xərclər (kommunal)', 'the service charges', 'коммунальные платежи'],
      ['der Schlüssel', 'açar', 'the key', 'ключ'],
      ['die Heizung', 'istilik sistemi', 'the heating', 'отопление'],
      ['der Nachbar', 'qonşu', 'the neighbour', 'сосед'],
    ]),
    lesson('anmeldung', 'phrases', P, [
      ['Ich möchte mich anmelden.', 'Mən ünvan qeydiyyatından keçmək istəyirəm.', 'I would like to register my address.', 'Я хочу зарегистрировать адрес.'],
      ['Hier ist mein Reisepass.', 'Budur mənim pasportum.', 'Here is my passport.', 'Вот мой паспорт.'],
      ['Ich habe die Wohnungsgeberbestätigung.', 'Ev sahibinin təsdiqi məndədir.', 'I have the landlord confirmation.', 'У меня есть подтверждение от арендодателя.'],
      ['Ich bin neu hier.', 'Mən burada yeniyəm.', 'I am new here.', 'Я здесь недавно.'],
      ['Wie hoch ist die Miete?', 'Kirayə haqqı nə qədərdir?', 'How high is the rent?', 'Сколько стоит аренда?'],
      ['Sind die Nebenkosten inklusive?', 'Əlavə xərclər daxildir?', 'Are the service charges included?', 'Коммунальные платежи включены?'],
      ['Die Heizung funktioniert nicht.', 'İstilik sistemi işləmir.', 'The heating does not work.', 'Отопление не работает.'],
      ['Wann kann ich einziehen?', 'Nə vaxt köçə bilərəm?', 'When can I move in?', 'Когда я могу заехать?'],
      ['Ich brauche eine Meldebescheinigung.', 'Mənə qeydiyyat arayışı lazımdır.', 'I need a registration certificate.', 'Мне нужна справка о регистрации.'],
    ]),
  ]),
  unit('phone', 'A2', t4('Telefon və görüşlər', 'Telefonieren und Termine', 'Phone calls and appointments', 'Телефон и встречи'), [
    lesson('phone-phrases', 'phrases', P, [
      ['Hier spricht Elnur Aliyev.', 'Elnur Əliyev danışır.', 'This is Elnur Aliyev speaking.', 'Говорит Эльнур Алиев.'],
      ['Kann ich bitte Frau Müller sprechen?', 'Zəhmət olmasa, xanım Müller ilə danışa bilərəm?', 'Could I speak to Mrs Müller, please?', 'Можно поговорить с госпожой Мюллер?'],
      ['Einen Moment, bitte.', 'Bir dəqiqə, zəhmət olmasa.', 'One moment, please.', 'Одну минуту, пожалуйста.'],
      ['Können Sie bitte langsamer sprechen?', 'Zəhmət olmasa, daha yavaş danışa bilərsiniz?', 'Could you speak more slowly, please?', 'Не могли бы вы говорить медленнее?'],
      ['Ich rufe später noch einmal an.', 'Mən sonra yenidən zəng edəcəyəm.', 'I will call again later.', 'Я перезвоню позже.'],
      ['Ich möchte einen Termin vereinbaren.', 'Mən görüş təyin etmək istəyirəm.', 'I would like to make an appointment.', 'Я хочу записаться на приём.'],
      ['Passt Ihnen Dienstag um zehn Uhr?', 'Çərşənbə axşamı saat onda sizə uyğundur?', 'Does Tuesday at ten suit you?', 'Вам подходит вторник в десять?'],
      ['Leider kann ich nicht kommen.', 'Təəssüf ki, gələ bilmirəm.', 'Unfortunately I cannot come.', 'К сожалению, я не могу прийти.'],
      ['Können wir den Termin verschieben?', 'Görüşü başqa vaxta keçirə bilərikmi?', 'Can we move the appointment?', 'Можем ли мы перенести встречу?'],
      ['Ich bestätige den Termin.', 'Görüşü təsdiqləyirəm.', 'I confirm the appointment.', 'Я подтверждаю встречу.'],
    ]),
    lesson('phone-words', 'vocab', V, [
      ['die Telefonnummer', 'telefon nömrəsi', 'the phone number', 'номер телефона'],
      ['die Nachricht', 'mesaj', 'the message', 'сообщение'],
      ['die Mailbox', 'səsli poçt', 'the voicemail', 'голосовая почта'],
      ['zurückrufen', 'geri zəng etmək', 'to call back', 'перезвонить'],
      ['erreichbar', 'əlçatan', 'reachable', 'доступный'],
      ['verbunden', 'qoşulmuş', 'connected', 'соединённый'],
      ['der Anrufer', 'zəng edən', 'the caller', 'звонящий'],
      ['besetzt', 'məşğul', 'busy / engaged', 'занято'],
    ]),
  ]),
  unit('boss', 'A2', t4('Rəis və iş yoldaşları ilə', 'Mit Chef und Kollegen', 'Talking to the boss and colleagues', 'С начальником и коллегами'), [
    lesson('boss-phrases', 'phrases', P, [
      ['Was soll ich als Nächstes machen?', 'Növbəti nə etməliyəm?', 'What should I do next?', 'Что мне делать дальше?'],
      ['Können Sie mir das bitte zeigen?', 'Zəhmət olmasa, mənə bunu göstərə bilərsiniz?', 'Could you show me that, please?', 'Не могли бы вы мне это показать?'],
      ['Ich bin heute krank und kann nicht kommen.', 'Bu gün xəstəyəm və gələ bilmirəm.', 'I am ill today and cannot come.', 'Сегодня я болен и не могу прийти.'],
      ['Ich komme leider zu spät.', 'Təəssüf ki, gecikirəm.', 'Unfortunately I will be late.', 'К сожалению, я опаздываю.'],
      ['Darf ich früher gehen?', 'Tez gedə bilərəmmi?', 'May I leave earlier?', 'Можно уйти пораньше?'],
      ['Ich möchte Urlaub beantragen.', 'Mən məzuniyyət üçün ərizə vermək istəyirəm.', 'I would like to request leave.', 'Я хочу подать заявление на отпуск.'],
      ['Ich habe einen Fehler gemacht.', 'Mən səhv etmişəm.', 'I made a mistake.', 'Я допустил ошибку.'],
      ['Können Sie mir helfen?', 'Mənə kömək edə bilərsiniz?', 'Can you help me?', 'Вы можете мне помочь?'],
      ['Das mache ich gleich.', 'Bunu dərhal edirəm.', 'I will do that right away.', 'Я сделаю это сразу.'],
      ['Vielen Dank für Ihre Hilfe.', 'Köməyinizə görə çox sağ olun.', 'Thank you very much for your help.', 'Большое спасибо за вашу помощь.'],
    ]),
    lesson('boss-words', 'vocab', V, [
      ['die Aufgabe', 'tapşırıq', 'the task', 'задача'],
      ['die Anweisung', 'göstəriş', 'the instruction', 'указание'],
      ['die Überstunden', 'əlavə iş saatları', 'the overtime', 'сверхурочные'],
      ['die Besprechung', 'iclas', 'the meeting', 'совещание'],
      ['pünktlich', 'vaxtında', 'on time', 'вовремя'],
      ['die Probezeit', 'sınaq müddəti', 'the probation period', 'испытательный срок'],
      ['die Krankmeldung', 'xəstəlik barədə bildiriş', 'the sick note', 'больничный'],
      ['das Team', 'komanda', 'the team', 'команда'],
    ]),
  ]),
  unit('transport', 'A2', t4('Nəqliyyat və yol soruşmaq', 'Verkehr und Wegbeschreibung', 'Transport and directions', 'Транспорт и дорога'), [
    lesson('transport-words', 'vocab', V, [
      ['der Bahnhof', 'vağzal', 'the station', 'вокзал'],
      ['die Haltestelle', 'dayanacaq (nəqliyyat)', 'the stop', 'остановка'],
      ['der Bus', 'avtobus', 'the bus', 'автобус'],
      ['die U-Bahn', 'metro', 'the underground', 'метро'],
      ['die Fahrkarte', 'bilet', 'the ticket', 'билет'],
      ['das Gleis', 'qatar yolu', 'the platform / track', 'путь'],
      ['die Verspätung', 'gecikmə', 'the delay', 'опоздание'],
      ['links / rechts', 'sola / sağa', 'left / right', 'налево / направо'],
      ['geradeaus', 'düz irəli', 'straight ahead', 'прямо'],
      ['umsteigen', 'başqa nəqliyyata keçmək', 'to change (trains)', 'пересаживаться'],
    ]),
    lesson('directions', 'phrases', P, [
      ['Entschuldigung, wo ist der Bahnhof?', 'Bağışlayın, vağzal haradadır?', 'Excuse me, where is the station?', 'Извините, где вокзал?'],
      ['Gehen Sie geradeaus und dann links.', 'Düz gedin, sonra sola dönün.', 'Go straight ahead and then left.', 'Идите прямо, потом налево.'],
      ['Wie komme ich zum Bürgeramt?', 'Vətəndaş xidmətinə necə gedə bilərəm?', "How do I get to the citizens' office?", 'Как мне добраться до Бюргерамта?'],
      ['Welche Linie fährt zum Flughafen?', 'Hansı xətt hava limanına gedir?', 'Which line goes to the airport?', 'Какая линия идёт в аэропорт?'],
      ['Eine Monatskarte, bitte.', 'Aylıq bilet, zəhmət olmasa.', 'A monthly ticket, please.', 'Месячный билет, пожалуйста.'],
      ['Wann fährt der nächste Zug?', 'Növbəti qatar nə vaxt yola düşür?', 'When does the next train leave?', 'Когда отправляется следующий поезд?'],
      ['Der Zug hat zehn Minuten Verspätung.', 'Qatar on dəqiqə gecikir.', 'The train is ten minutes late.', 'Поезд опаздывает на десять минут.'],
      ['Muss ich umsteigen?', 'Başqa nəqliyyata keçməliyəm?', 'Do I have to change?', 'Мне нужно делать пересадку?'],
      ['Ist hier noch frei?', 'Burada yer boşdur?', 'Is this seat free?', 'Здесь свободно?'],
    ]),
  ]),
  unit('office', 'A2', t4('Rəsmi məktublar və idarələr', 'Behördenbriefe und Ämter', 'Official letters and offices', 'Официальные письма и ведомства'), [
    lesson('office-words', 'vocab', V, [
      ['die Behörde', 'dövlət idarəsi', 'the authority', 'ведомство'],
      ['das Formular', 'blank', 'the form', 'бланк'],
      ['der Antrag', 'ərizə', 'the application', 'заявление'],
      ['die Frist', 'son tarix', 'the deadline', 'срок'],
      ['die Unterschrift', 'imza', 'the signature', 'подпись'],
      ['der Bescheid', 'rəsmi qərar məktubu', 'the official notice', 'уведомление о решении'],
      ['die Aufenthaltserlaubnis', 'yaşayış icazəsi', 'the residence permit', 'вид на жительство'],
      ['die Steuer-ID', 'vergi nömrəsi', 'the tax ID', 'налоговый номер'],
      ['die Ausländerbehörde', 'miqrasiya idarəsi', 'the immigration office', 'миграционная служба'],
      ['beantragen', 'ərizə ilə müraciət etmək', 'to apply for', 'подавать заявление'],
    ]),
    lesson('office-phrases', 'phrases', P, [
      ['Ich habe einen Brief vom Amt bekommen.', 'Mən idarədən məktub almışam.', 'I received a letter from the authority.', 'Я получил письмо из ведомства.'],
      ['Bitte füllen Sie das Formular aus.', 'Zəhmət olmasa, blanki doldurun.', 'Please fill in the form.', 'Пожалуйста, заполните бланк.'],
      ['Bis wann muss ich antworten?', 'Nə vaxta qədər cavab verməliyəm?', 'By when do I have to reply?', 'До какого срока я должен ответить?'],
      ['Welche Unterlagen brauche ich?', 'Mənə hansı sənədlər lazımdır?', 'Which documents do I need?', 'Какие документы мне нужны?'],
      ['Ich möchte meine Aufenthaltserlaubnis verlängern.', 'Yaşayış icazəmi uzatmaq istəyirəm.', 'I would like to extend my residence permit.', 'Я хочу продлить вид на жительство.'],
      ['Bitte unterschreiben Sie hier.', 'Zəhmət olmasa, burada imza atın.', 'Please sign here.', 'Пожалуйста, подпишите здесь.'],
      ['Ich lege den Bescheid bei.', 'Qərar məktubunu əlavə edirəm.', 'I am enclosing the notice.', 'Я прилагаю уведомление.'],
      ['Mit freundlichen Grüßen', 'Hörmətlə', 'Kind regards', 'С уважением'],
      ['Sehr geehrte Damen und Herren,', 'Hörmətli xanımlar və cənablar,', 'Dear Sir or Madam,', 'Уважаемые дамы и господа,'],
    ]),
  ]),
];

export const unitById = (id: string): Unit | undefined => GERMAN_UNITS.find((u) => u.id === id);
