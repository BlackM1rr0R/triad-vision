// "Bizə yazın" call-to-action (components/site/WriteUsCta.tsx): the public site has ONE general message form (/contact#write-us,
// delivered to Workspace › Mail). Where other request forms used to sit (no vacancy found, closed vacancy, service pages) this card links to it.
// Registered with registerCopy(pagesWriteUs).

const az = {
  writeUs: {
    title: 'İstədiyiniz cavabı tapmadınız?',
    text: 'Bizə yazın: sualınızı və ya axtardığınız işi qeyd edin, komandamız cavab versin.',
    button: 'Bizə yazın',
  },
};

const de = {
  writeUs: {
    title: 'Nichts Passendes gefunden?',
    text: 'Schreiben Sie uns: Nennen Sie Ihre Frage oder die gesuchte Stelle, unser Team antwortet Ihnen.',
    button: 'Schreiben Sie uns',
  },
};

const en = {
  writeUs: {
    title: 'Did not find what you need?',
    text: 'Write to us: tell us your question or the job you are looking for and our team will answer.',
    button: 'Write to us',
  },
};

const ru = {
  writeUs: {
    title: 'Не нашли то, что нужно?',
    text: 'Напишите нам: укажите вопрос или работу, которую вы ищете, и наша команда ответит.',
    button: 'Написать нам',
  },
};

const tr = {
  writeUs: {
    title: 'Aradığınızı bulamadınız mı?',
    text: 'Bize yazın: sorunuzu veya aradığınız işi belirtin, ekibimiz size cevap versin.',
    button: 'Bize yazın',
  },
};

const uk = {
  writeUs: {
    title: 'Не знайшли те, що потрібно?',
    text: 'Напишіть нам: вкажіть питання або роботу, яку ви шукаєте, і наша команда відповість.',
    button: 'Написати нам',
  },
};

export const pagesWriteUs = { az, de, en, ru, tr, uk };
