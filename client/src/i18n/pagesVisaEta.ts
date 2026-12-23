/** "Vizanız təxminən nə vaxt hazır olar?" card of the case view (components/portal/VisaEtaCard.tsx). Keys under visaEta.* */
const az = {
  visaEta: {
    title: 'Vizanız təxminən nə vaxt hazır olar?',
    estimate: 'Oxşar müraciətlərə əsasən təxmini: {{range}}',
    basedOn_one: '{{count}} oxşar müraciətin real müddətinə əsaslanır.',
    basedOn_other: '{{count}} oxşar müraciətin real müddətinə əsaslanır.',
    today: 'Bu gün',
    barLabel: 'Bu gündən təxmini tarixə qədər zaman xətti',
    disclaimer: 'Bu, keçmiş müraciətlərə əsaslanan təxmindir, zəmanət deyil; qərarı səfirlik verir.',
  },
};
const de = {
  visaEta: {
    title: 'Wann ist Ihr Visum voraussichtlich fertig?',
    estimate: 'Geschätzt anhand ähnlicher Anträge: {{range}}',
    basedOn_one: 'Basiert auf der tatsächlichen Dauer von {{count}} ähnlichen Antrag.',
    basedOn_other: 'Basiert auf der tatsächlichen Dauer von {{count}} ähnlichen Anträgen.',
    today: 'Heute',
    barLabel: 'Zeitleiste von heute bis zum geschätzten Zeitraum',
    disclaimer: 'Dies ist eine Schätzung auf Grundlage früherer Anträge, keine Garantie; die Entscheidung trifft die Botschaft.',
  },
};
const en = {
  visaEta: {
    title: 'When will your visa roughly be ready?',
    estimate: 'Estimated from similar applications: {{range}}',
    basedOn_one: 'Based on the real duration of {{count}} similar application.',
    basedOn_other: 'Based on the real duration of {{count}} similar applications.',
    today: 'Today',
    barLabel: 'Timeline from today to the estimated period',
    disclaimer: 'This is an estimate based on past applications, not a guarantee; the embassy makes the decision.',
  },
};
const ru = {
  visaEta: {
    title: 'Когда примерно будет готова ваша виза?',
    estimate: 'Ориентировочно по похожим заявкам: {{range}}',
    basedOn_one: 'Основано на реальных сроках {{count}} похожей заявки.',
    basedOn_few: 'Основано на реальных сроках {{count}} похожих заявок.',
    basedOn_many: 'Основано на реальных сроках {{count}} похожих заявок.',
    basedOn_other: 'Основано на реальных сроках {{count}} похожих заявок.',
    today: 'Сегодня',
    barLabel: 'Шкала времени от сегодняшнего дня до ориентировочного срока',
    disclaimer: 'Это оценка на основе прошлых заявок, а не гарантия; решение принимает посольство.',
  },
};
const tr = {
  visaEta: {
    title: 'Vizeniz yaklaşık ne zaman hazır olur?',
    estimate: 'Benzer başvurulara göre tahmini: {{range}}',
    basedOn_one: '{{count}} benzer başvurunun gerçek süresine dayanır.',
    basedOn_other: '{{count}} benzer başvurunun gerçek süresine dayanır.',
    today: 'Bugün',
    barLabel: 'Bugünden tahmini döneme kadar zaman çizelgesi',
    disclaimer: 'Bu, geçmiş başvurulara dayanan bir tahmindir, garanti değildir; kararı büyükelçilik verir.',
  },
};
const uk = {
  visaEta: {
    title: 'Коли приблизно буде готова ваша віза?',
    estimate: 'Орієнтовно за схожими заявками: {{range}}',
    basedOn_one: 'Ґрунтується на реальних термінах {{count}} схожої заявки.',
    basedOn_few: 'Ґрунтується на реальних термінах {{count}} схожих заявок.',
    basedOn_many: 'Ґрунтується на реальних термінах {{count}} схожих заявок.',
    basedOn_other: 'Ґрунтується на реальних термінах {{count}} схожих заявок.',
    today: 'Сьогодні',
    barLabel: 'Шкала часу від сьогодні до орієнтовного терміну',
    disclaimer: 'Це оцінка на основі минулих заявок, а не гарантія; рішення ухвалює посольство.',
  },
};

export const pagesVisaEta = { az, de, en, ru, tr, uk };
