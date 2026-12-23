/** Employer portal: compare 2–3 presented candidates side by side (components/company/CandidateCompare.tsx). Keys: employerCompare.* */
interface Copy {
  button: string;
  select: string;
  hint: string;
  max: string;
  title: string;
  close: string;
  clear: string;
  loading: string;
  error: string;
  yes: string;
  no: string;
  rows: Record<'vacancy' | 'profession' | 'experience' | 'german' | 'certificate' | 'licence' | 'documents' | 'stage' | 'status' | 'video', string>;
  noVideo: string;
  privacy: string;
}

const az: Copy = {
  button: 'Müqayisə et',
  select: 'Müqayisə üçün seç: {{name}}',
  hint: 'Müqayisə üçün 2–3 namizəd seçin.',
  max: 'Ən çox 3 namizəd müqayisə edilə bilər.',
  title: 'Namizədlərin müqayisəsi',
  close: 'Bağla',
  clear: 'Seçimi təmizlə',
  loading: 'Müqayisə hazırlanır…',
  error: 'Müqayisəni yükləmək alınmadı.',
  yes: 'Bəli',
  no: 'Xeyr',
  rows: { vacancy: 'Vakansiya', profession: 'Peşə', experience: 'Təcrübə', german: 'Alman dili', certificate: 'Alman dili sertifikatı', licence: 'Sürücülük vəsiqəsi', documents: 'Sənədlərin hazırlığı', stage: 'Mərhələ', status: 'Status', video: 'Video təqdimat' },
  noVideo: 'Yoxdur',
  privacy: 'Yalnız namizədlərin siyahıda artıq göstərilən məlumatları. Əlaqə və pasport məlumatları göstərilmir.',
};
const de: Copy = {
  button: 'Vergleichen',
  select: 'Zum Vergleich auswählen: {{name}}',
  hint: 'Wählen Sie 2–3 Kandidaten zum Vergleich aus.',
  max: 'Es können höchstens 3 Kandidaten verglichen werden.',
  title: 'Kandidatenvergleich',
  close: 'Schließen',
  clear: 'Auswahl aufheben',
  loading: 'Vergleich wird vorbereitet …',
  error: 'Der Vergleich konnte nicht geladen werden.',
  yes: 'Ja',
  no: 'Nein',
  rows: { vacancy: 'Stelle', profession: 'Beruf', experience: 'Erfahrung', german: 'Deutsch', certificate: 'Deutschzertifikat', licence: 'Führerschein', documents: 'Stand der Unterlagen', stage: 'Phase', status: 'Status', video: 'Video-Vorstellung' },
  noVideo: 'Keines',
  privacy: 'Nur Angaben, die Sie in der Kandidatenliste ohnehin sehen. Kontakt- und Passdaten werden nicht angezeigt.',
};
const en: Copy = {
  button: 'Compare',
  select: 'Select for comparison: {{name}}',
  hint: 'Select 2–3 candidates to compare.',
  max: 'At most 3 candidates can be compared.',
  title: 'Candidate comparison',
  close: 'Close',
  clear: 'Clear selection',
  loading: 'Preparing the comparison…',
  error: 'The comparison could not be loaded.',
  yes: 'Yes',
  no: 'No',
  rows: { vacancy: 'Vacancy', profession: 'Profession', experience: 'Experience', german: 'German', certificate: 'German certificate', licence: 'Driving licence', documents: 'Document readiness', stage: 'Stage', status: 'Status', video: 'Video introduction' },
  noVideo: 'None',
  privacy: 'Only details you already see in the candidate list. Contact and passport data are never shown.',
};
const ru: Copy = {
  button: 'Сравнить',
  select: 'Выбрать для сравнения: {{name}}',
  hint: 'Выберите 2–3 кандидатов для сравнения.',
  max: 'Сравнивать можно не больше 3 кандидатов.',
  title: 'Сравнение кандидатов',
  close: 'Закрыть',
  clear: 'Сбросить выбор',
  loading: 'Готовим сравнение…',
  error: 'Не удалось загрузить сравнение.',
  yes: 'Да',
  no: 'Нет',
  rows: { vacancy: 'Вакансия', profession: 'Профессия', experience: 'Опыт', german: 'Немецкий', certificate: 'Сертификат по немецкому', licence: 'Водительские права', documents: 'Готовность документов', stage: 'Этап', status: 'Статус', video: 'Видео-представление' },
  noVideo: 'Нет',
  privacy: 'Только данные, которые вы и так видите в списке кандидатов. Контактные и паспортные данные не показываются.',
};
const tr: Copy = {
  button: 'Karşılaştır',
  select: 'Karşılaştırmak için seç: {{name}}',
  hint: 'Karşılaştırmak için 2–3 aday seçin.',
  max: 'En fazla 3 aday karşılaştırılabilir.',
  title: 'Aday karşılaştırması',
  close: 'Kapat',
  clear: 'Seçimi temizle',
  loading: 'Karşılaştırma hazırlanıyor…',
  error: 'Karşılaştırma yüklenemedi.',
  yes: 'Evet',
  no: 'Hayır',
  rows: { vacancy: 'İlan', profession: 'Meslek', experience: 'Deneyim', german: 'Almanca', certificate: 'Almanca sertifikası', licence: 'Ehliyet', documents: 'Belge hazırlığı', stage: 'Aşama', status: 'Durum', video: 'Video tanıtım' },
  noVideo: 'Yok',
  privacy: 'Yalnızca aday listesinde zaten gördüğünüz bilgiler. İletişim ve pasaport bilgileri gösterilmez.',
};
const uk: Copy = {
  button: 'Порівняти',
  select: 'Вибрати для порівняння: {{name}}',
  hint: 'Виберіть 2–3 кандидатів для порівняння.',
  max: 'Порівнювати можна не більше 3 кандидатів.',
  title: 'Порівняння кандидатів',
  close: 'Закрити',
  clear: 'Скинути вибір',
  loading: 'Готуємо порівняння…',
  error: 'Не вдалося завантажити порівняння.',
  yes: 'Так',
  no: 'Ні',
  rows: { vacancy: 'Вакансія', profession: 'Професія', experience: 'Досвід', german: 'Німецька', certificate: 'Сертифікат з німецької', licence: 'Посвідчення водія', documents: 'Готовність документів', stage: 'Етап', status: 'Статус', video: 'Відео-представлення' },
  noVideo: 'Немає',
  privacy: 'Лише дані, які ви й так бачите в списку кандидатів. Контактні та паспортні дані не показуються.',
};

export const pagesEmployerCompare = { az: { employerCompare: az }, de: { employerCompare: de }, en: { employerCompare: en }, ru: { employerCompare: ru }, tr: { employerCompare: tr }, uk: { employerCompare: uk } };
