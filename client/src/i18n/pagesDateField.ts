// Masked date / time input (components/ui/DateField): placeholders and error texts.

const az = {
  dateField: {
    ph: { date: 'GG.AA.İİİİ', time: 'SS:DD', datetime: 'GG.AA.İİİİ SS:DD' },
    err: { invalid: 'Tarix və ya vaxt düzgün deyil', range: 'Bu tarix icazə verilən aralıqda deyil', incomplete: 'Tam yazın, məsələn 05.03.2027', required: 'Bu xana məcburidir' },
  },
};

const de: typeof az = {
  dateField: {
    ph: { date: 'TT.MM.JJJJ', time: 'HH:MM', datetime: 'TT.MM.JJJJ HH:MM' },
    err: { invalid: 'Datum oder Uhrzeit ist ungültig', range: 'Dieses Datum liegt nicht im erlaubten Zeitraum', incomplete: 'Bitte vollständig eingeben, z. B. 05.03.2027', required: 'Pflichtfeld' },
  },
};

const en: typeof az = {
  dateField: {
    ph: { date: 'DD.MM.YYYY', time: 'HH:MM', datetime: 'DD.MM.YYYY HH:MM' },
    err: { invalid: 'The date or time is not valid', range: 'This date is outside the allowed range', incomplete: 'Enter it in full, e.g. 05.03.2027', required: 'This field is required' },
  },
};

const ru: typeof az = {
  dateField: {
    ph: { date: 'ДД.ММ.ГГГГ', time: 'ЧЧ:ММ', datetime: 'ДД.ММ.ГГГГ ЧЧ:ММ' },
    err: { invalid: 'Дата или время указаны неверно', range: 'Эта дата вне допустимого диапазона', incomplete: 'Введите полностью, например 05.03.2027', required: 'Обязательное поле' },
  },
};

export const pagesDateField = { az, de, en, ru };
export default pagesDateField;
