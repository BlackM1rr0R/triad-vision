// Client cabinet look (2026-12): who acts now on the current stage, document cards (upload again / open), the
// "next appointment" card of the home and the message when a stage was completed. Registered with
// registerCopy(pagesCabinetUi). All six languages.

const az = {
  cabUi: {
    who: {
      client: 'Növbə sizdədir',
      team: 'Növbə komandamızdadır',
      embassy: 'Növbə səfirlikdədir',
      also: 'Sizin də bir tapşırığınız var',
    },
    stage: {
      doneNoDate: 'tamamlanıb',
      startedOn: 'tamamlanıb (başlanğıc: {{date}})',
      noDate: 'tarix sonra bəlli olacaq',
      appointment: 'görüş: {{date}}',
      completed: 'Təbriklər! «{{stage}}» mərhələsi tamamlandı.',
    },
    doc: { reupload: 'Yenidən yüklə', upload: 'Yüklə' },
    appt: {
      title: 'Növbəti görüş',
      office: 'Ofisə gəliş',
      open: 'Ətraflı',
      empty: 'Hazırda təyin olunmuş görüş yoxdur. Görüş vaxtı bəlli olanda burada görünəcək.',
      book: 'Ofisə gəliş təyin et',
    },
  },
};

const de: typeof az = {
  cabUi: {
    who: {
      client: 'Sie sind an der Reihe',
      team: 'Unser Team ist an der Reihe',
      embassy: 'Die Botschaft ist an der Reihe',
      also: 'Auch für Sie gibt es eine Aufgabe',
    },
    stage: {
      doneNoDate: 'erledigt',
      startedOn: 'erledigt (Beginn: {{date}})',
      noDate: 'Datum steht noch nicht fest',
      appointment: 'Termin: {{date}}',
      completed: 'Glückwunsch! Der Schritt „{{stage}}“ ist erledigt.',
    },
    doc: { reupload: 'Neu hochladen', upload: 'Hochladen' },
    appt: {
      title: 'Nächster Termin',
      office: 'Besuch im Büro',
      open: 'Details',
      empty: 'Zurzeit ist kein Termin festgelegt. Sobald ein Termin feststeht, sehen Sie ihn hier.',
      book: 'Bürotermin buchen',
    },
  },
};

const en: typeof az = {
  cabUi: {
    who: {
      client: 'It is your turn',
      team: 'It is our team’s turn',
      embassy: 'It is the embassy’s turn',
      also: 'There is a task for you too',
    },
    stage: {
      doneNoDate: 'completed',
      startedOn: 'completed (started {{date}})',
      noDate: 'date not known yet',
      appointment: 'appointment: {{date}}',
      completed: 'Well done! The stage “{{stage}}” is completed.',
    },
    doc: { reupload: 'Upload again', upload: 'Upload' },
    appt: {
      title: 'Next appointment',
      office: 'Visit to our office',
      open: 'Details',
      empty: 'No appointment is set right now. You will see it here as soon as the time is known.',
      book: 'Book an office visit',
    },
  },
};

const ru: typeof az = {
  cabUi: {
    who: {
      client: 'Сейчас ваша очередь',
      team: 'Сейчас очередь нашей команды',
      embassy: 'Сейчас очередь посольства',
      also: 'Для вас тоже есть задача',
    },
    stage: {
      doneNoDate: 'завершено',
      startedOn: 'завершено (начало: {{date}})',
      noDate: 'дата станет известна позже',
      appointment: 'приём: {{date}}',
      completed: 'Поздравляем! Этап «{{stage}}» завершён.',
    },
    doc: { reupload: 'Загрузить заново', upload: 'Загрузить' },
    appt: {
      title: 'Ближайшая встреча',
      office: 'Визит в офис',
      open: 'Подробнее',
      empty: 'Сейчас встреч не назначено. Когда время станет известно, оно появится здесь.',
      book: 'Записаться в офис',
    },
  },
};

const tr: typeof az = {
  cabUi: {
    who: {
      client: 'Sıra sizde',
      team: 'Sıra ekibimizde',
      embassy: 'Sıra büyükelçilikte',
      also: 'Sizin için de bir görev var',
    },
    stage: {
      doneNoDate: 'tamamlandı',
      startedOn: 'tamamlandı (başlangıç: {{date}})',
      noDate: 'tarih daha sonra belli olacak',
      appointment: 'randevu: {{date}}',
      completed: 'Tebrikler! “{{stage}}” aşaması tamamlandı.',
    },
    doc: { reupload: 'Yeniden yükle', upload: 'Yükle' },
    appt: {
      title: 'Sıradaki randevu',
      office: 'Ofis ziyareti',
      open: 'Ayrıntılar',
      empty: 'Şu anda belirlenmiş bir randevu yok. Tarih belli olunca burada görünecek.',
      book: 'Ofis randevusu al',
    },
  },
};

const uk: typeof az = {
  cabUi: {
    who: {
      client: 'Зараз ваша черга',
      team: 'Зараз черга нашої команди',
      embassy: 'Зараз черга посольства',
      also: 'Для вас теж є завдання',
    },
    stage: {
      doneNoDate: 'завершено',
      startedOn: 'завершено (початок: {{date}})',
      noDate: 'дата стане відома пізніше',
      appointment: 'прийом: {{date}}',
      completed: 'Вітаємо! Етап «{{stage}}» завершено.',
    },
    doc: { reupload: 'Завантажити знову', upload: 'Завантажити' },
    appt: {
      title: 'Найближча зустріч',
      office: 'Візит до офісу',
      open: 'Докладніше',
      empty: 'Зараз зустрічей не призначено. Коли час стане відомий, він зʼявиться тут.',
      book: 'Записатися до офісу',
    },
  },
};

export const pagesCabinetUi = { az, de, en, ru, tr, uk };
