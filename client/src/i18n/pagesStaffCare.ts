// Staff screens: the "Hazır cavablar" button of the message composers (components/staffDesk/CannedReplies), the
// read-only "first 30 days in Germany" card on the case page (components/postArrival/First30AdminCard) and the
// approved WhatsApp templates of reminders (Admin → Messaging → Providers, components/admin/WaTemplatesPanel).
// Registered with registerCopy(pagesStaffCare) by those modules.

const az = {
  scare: {
    canned: { button: 'Hazır cavablar', close: 'Bağla' },
    first30: {
      title: 'Almaniyada ilk 30 gün',
      hint: 'Müştərinin kabinetdə qeyd etdiyi işlər. Yalnız baxış üçündür: qeydləri müştəri özü edir.',
      arrived: 'Gəliş: {{date}}',
      noArrival: 'Gəliş tarixi hələ qeyd olunmayıb.',
      progress: '{{done}} / {{total}}',
      done: 'Edilib: {{date}}',
      open: 'Hələ yox',
      anmeldungLate: 'Anmeldung gəlişdən 14 gün sonra hələ qeyd olunmayıb. Müştəriyə bir dəfə xatırlatma gedir.',
    },
    wa: {
      title: 'WhatsApp şablonları (xatırlatmalar)',
      hint: 'Meta biznesin özünün başlatdığı mesajları (24 saatlıq pəncərədən kənarda) yalnız təsdiqlənmiş şablonla çatdırır. Hər xatırlatma növü üçün Meta-da təsdiqlənmiş şablonun adını yazın. Boş saxlasanız, indiki qayda qalır: sənəd xatırlatması WhatsApp-a getmir, görüş xatırlatması adi mətnlə gedir.',
      name: 'Şablon adı',
      lang: 'Dil kodu',
      langAuto: 'Boş = müştərinin dili (az, de, en, ru)',
      vars: 'Dəyişənlər',
      var: { firstName: 'ad', count: 'sənəd sayı', documents: 'sənəd siyahısı', dateTime: 'tarix və saat' },
      kind: {
        MISSING_DOCS: 'Çatışmayan sənədlər',
        APPOINTMENT_EMBASSY: 'Səfirlik görüşü',
        GERMAN_EXAM: 'Alman dili imtahanı',
        BOOKING: 'Məsləhət / ofis görüşü',
        INTERVIEW: 'İş müsahibəsi',
      },
      save: 'Yadda saxla',
      saved: 'Şablonlar yadda saxlanıldı',
      invalid: 'Ad yalnız kiçik latın hərfləri, rəqəmlər və _ ola bilər. Dil kodu: az, de, en, ru, en_US kimi.',
      help: 'Meta-da yaradılmalı şablonlar',
      helpIntro: 'Meta Business → WhatsApp Manager → Message templates bölməsində hər birini "Utility" kateqoriyası ilə yaradın. Eyni adla 4 dil əlavə edin (az, de, ru, en). Dəyişənlərin sırası dəyişməməlidir.',
      suggested: 'Tövsiyə olunan ad',
    },
  },
};

type Copy = typeof az;

const de: Copy = {
  scare: {
    canned: { button: 'Textbausteine', close: 'Schließen' },
    first30: {
      title: 'Die ersten 30 Tage in Deutschland',
      hint: 'Was der Kunde im Kundenbereich abgehakt hat. Nur zur Ansicht: Die Haken setzt der Kunde selbst.',
      arrived: 'Ankunft: {{date}}',
      noArrival: 'Noch kein Ankunftsdatum erfasst.',
      progress: '{{done}} / {{total}}',
      done: 'Erledigt: {{date}}',
      open: 'Noch offen',
      anmeldungLate: 'Anmeldung 14 Tage nach der Ankunft noch nicht abgehakt. Der Kunde erhält einmal eine Erinnerung.',
    },
    wa: {
      title: 'WhatsApp-Vorlagen (Erinnerungen)',
      hint: 'Meta stellt von uns gestartete Nachrichten (außerhalb des 24-Stunden-Fensters) nur als genehmigte Vorlage zu. Tragen Sie je Erinnerungsart den Namen der in Meta genehmigten Vorlage ein. Leer = wie bisher: Dokument-Erinnerungen gehen nicht per WhatsApp, Termin-Erinnerungen als freier Text.',
      name: 'Vorlagenname',
      lang: 'Sprachcode',
      langAuto: 'Leer = Sprache des Kunden (az, de, en, ru)',
      vars: 'Variablen',
      var: { firstName: 'Vorname', count: 'Anzahl Dokumente', documents: 'Dokumentliste', dateTime: 'Datum und Uhrzeit' },
      kind: {
        MISSING_DOCS: 'Fehlende Dokumente',
        APPOINTMENT_EMBASSY: 'Botschaftstermin',
        GERMAN_EXAM: 'Deutschprüfung',
        BOOKING: 'Beratung / Bürotermin',
        INTERVIEW: 'Vorstellungsgespräch',
      },
      save: 'Speichern',
      saved: 'Vorlagen gespeichert',
      invalid: 'Name nur aus Kleinbuchstaben, Ziffern und _. Sprachcode z. B. az, de, en, ru, en_US.',
      help: 'In Meta anzulegende Vorlagen',
      helpIntro: 'Legen Sie jede unter Meta Business → WhatsApp Manager → Message templates mit der Kategorie „Utility“ an, mit demselben Namen in 4 Sprachen (az, de, ru, en). Die Reihenfolge der Variablen darf sich nicht ändern.',
      suggested: 'Empfohlener Name',
    },
  },
};

const en: Copy = {
  scare: {
    canned: { button: 'Canned replies', close: 'Close' },
    first30: {
      title: 'First 30 days in Germany',
      hint: 'What the client ticked in the cabinet. Read only: the client sets the ticks.',
      arrived: 'Arrived: {{date}}',
      noArrival: 'No arrival date recorded yet.',
      progress: '{{done}} / {{total}}',
      done: 'Done: {{date}}',
      open: 'Not yet',
      anmeldungLate: 'Anmeldung not ticked 14 days after the arrival. The client gets one reminder.',
    },
    wa: {
      title: 'WhatsApp templates (reminders)',
      hint: 'Meta only delivers messages we start (outside the 24-hour window) as an approved template. Enter the name of the template approved in Meta for each reminder kind. Empty = as today: document reminders do not go by WhatsApp, appointment reminders go as free text.',
      name: 'Template name',
      lang: 'Language code',
      langAuto: 'Empty = the client’s language (az, de, en, ru)',
      vars: 'Variables',
      var: { firstName: 'first name', count: 'document count', documents: 'document list', dateTime: 'date and time' },
      kind: {
        MISSING_DOCS: 'Missing documents',
        APPOINTMENT_EMBASSY: 'Embassy appointment',
        GERMAN_EXAM: 'German exam',
        BOOKING: 'Consultation / office visit',
        INTERVIEW: 'Job interview',
      },
      save: 'Save',
      saved: 'Templates saved',
      invalid: 'Name: lower-case letters, digits and _ only. Language code like az, de, en, ru, en_US.',
      help: 'Templates to create in Meta',
      helpIntro: 'Create each one in Meta Business → WhatsApp Manager → Message templates, category "Utility", with the same name in 4 languages (az, de, ru, en). Keep the order of the variables.',
      suggested: 'Suggested name',
    },
  },
};

const ru: Copy = {
  scare: {
    canned: { button: 'Готовые ответы', close: 'Закрыть' },
    first30: {
      title: 'Первые 30 дней в Германии',
      hint: 'Что клиент отметил в кабинете. Только просмотр: отметки ставит сам клиент.',
      arrived: 'Прибытие: {{date}}',
      noArrival: 'Дата прибытия ещё не указана.',
      progress: '{{done}} / {{total}}',
      done: 'Сделано: {{date}}',
      open: 'Ещё нет',
      anmeldungLate: 'Anmeldung не отмечен через 14 дней после прибытия. Клиент получит одно напоминание.',
    },
    wa: {
      title: 'Шаблоны WhatsApp (напоминания)',
      hint: 'Meta доставляет сообщения, которые начинаем мы (вне 24-часового окна), только как одобренный шаблон. Укажите для каждого вида напоминания имя шаблона, одобренного в Meta. Пусто = как сейчас: напоминания о документах не идут в WhatsApp, напоминания о встречах — обычным текстом.',
      name: 'Имя шаблона',
      lang: 'Код языка',
      langAuto: 'Пусто = язык клиента (az, de, en, ru)',
      vars: 'Переменные',
      var: { firstName: 'имя', count: 'число документов', documents: 'список документов', dateTime: 'дата и время' },
      kind: {
        MISSING_DOCS: 'Недостающие документы',
        APPOINTMENT_EMBASSY: 'Визит в посольство',
        GERMAN_EXAM: 'Экзамен по немецкому',
        BOOKING: 'Консультация / визит в офис',
        INTERVIEW: 'Собеседование',
      },
      save: 'Сохранить',
      saved: 'Шаблоны сохранены',
      invalid: 'Имя: только строчные латинские буквы, цифры и _. Код языка: az, de, en, ru, en_US и т. п.',
      help: 'Шаблоны, которые нужно создать в Meta',
      helpIntro: 'Создайте каждый в Meta Business → WhatsApp Manager → Message templates, категория «Utility», с одним именем на 4 языках (az, de, ru, en). Порядок переменных не меняйте.',
      suggested: 'Рекомендуемое имя',
    },
  },
};

export const pagesStaffCare = { az, de, en, ru };
