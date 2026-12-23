/**
 * Printable personal document folder (/account/cases/:id/print-folder): cover sheet, checklist, one separator sheet
 * per document. Keys under printFolder.*. All six languages. Only data the client already sees in the case view.
 * Placeholders: {{n}} / {{total}} sheet counter, {{done}} / {{total}} accepted count.
 */
interface Copy {
  open: string;
  title: string;
  intro: string;
  print: string;
  back: string;
  loading: string;
  error: string;
  empty: string;
  coverTitle: string;
  client: string;
  caseNo: string;
  phone: string;
  printedOn: string;
  checklistTitle: string;
  progress: string;
  accepted: string;
  pending: string;
  required: string;
  optional: string;
  sheetOf: string;
  whatToPut: string;
}

const az: Copy = {
  open: 'Qovluğu çap et',
  title: 'Sənəd qovluğum',
  intro: 'Sənədlərinizin çap olunmuş qovluğu: üz səhifəsi, siyahı və hər sənəd üçün ayırıcı vərəq. Qovluğa A4 vərəqləri yerləşdirin.',
  print: 'Çap et',
  back: 'Müraciətə qayıt',
  loading: 'Yüklənir…',
  error: 'Qovluğu açmaq mümkün olmadı. Yenidən cəhd edin.',
  empty: 'Hələ sənəd siyahısı yoxdur. Siyahı hazır olanda burada görünəcək.',
  coverTitle: 'Sənəd qovluğu',
  client: 'Müştəri',
  caseNo: 'Müraciət nömrəsi',
  phone: 'Telefon',
  printedOn: 'Çap tarixi',
  checklistTitle: 'Sənəd siyahısı',
  progress: 'Qəbul olunub: {{done}} / {{total}}',
  accepted: 'Qəbul olunub',
  pending: 'Gözlənilir',
  required: 'Mütləq',
  optional: 'İstəyə görə',
  sheetOf: 'Sənəd {{n}} / {{total}}',
  whatToPut: 'Bura nə qoyulur',
};
const de: Copy = {
  open: 'Mappe drucken',
  title: 'Meine Dokumentenmappe',
  intro: 'Ihre gedruckte Dokumentenmappe: Deckblatt, Checkliste und ein Trennblatt je Dokument. Legen Sie die A4-Blätter in einen Ordner.',
  print: 'Drucken',
  back: 'Zurück zum Antrag',
  loading: 'Wird geladen…',
  error: 'Die Mappe konnte nicht geöffnet werden. Bitte erneut versuchen.',
  empty: 'Es gibt noch keine Dokumentenliste. Sie erscheint hier, sobald sie bereit ist.',
  coverTitle: 'Dokumentenmappe',
  client: 'Kunde',
  caseNo: 'Antragsnummer',
  phone: 'Telefon',
  printedOn: 'Gedruckt am',
  checklistTitle: 'Checkliste der Dokumente',
  progress: 'Akzeptiert: {{done}} / {{total}}',
  accepted: 'Akzeptiert',
  pending: 'Ausstehend',
  required: 'Pflicht',
  optional: 'Optional',
  sheetOf: 'Dokument {{n}} / {{total}}',
  whatToPut: 'Was hier hineingehört',
};
const en: Copy = {
  open: 'Print folder',
  title: 'My document folder',
  intro: 'Your printed document folder: a cover sheet, a checklist and one separator sheet per document. Put the A4 sheets into a ring binder.',
  print: 'Print',
  back: 'Back to my application',
  loading: 'Loading…',
  error: 'The folder could not be opened. Please try again.',
  empty: 'There is no document list yet. It will appear here when it is ready.',
  coverTitle: 'Document folder',
  client: 'Client',
  caseNo: 'Application number',
  phone: 'Phone',
  printedOn: 'Printed on',
  checklistTitle: 'Document checklist',
  progress: 'Accepted: {{done}} / {{total}}',
  accepted: 'Accepted',
  pending: 'Pending',
  required: 'Required',
  optional: 'Optional',
  sheetOf: 'Document {{n}} / {{total}}',
  whatToPut: 'What goes here',
};
const ru: Copy = {
  open: 'Распечатать папку',
  title: 'Моя папка с документами',
  intro: 'Ваша печатная папка с документами: титульный лист, список и разделитель для каждого документа. Сложите листы A4 в папку.',
  print: 'Печать',
  back: 'Назад к заявке',
  loading: 'Загрузка…',
  error: 'Не удалось открыть папку. Попробуйте ещё раз.',
  empty: 'Списка документов пока нет. Он появится здесь, когда будет готов.',
  coverTitle: 'Папка с документами',
  client: 'Клиент',
  caseNo: 'Номер заявки',
  phone: 'Телефон',
  printedOn: 'Дата печати',
  checklistTitle: 'Список документов',
  progress: 'Принято: {{done}} / {{total}}',
  accepted: 'Принят',
  pending: 'Ожидается',
  required: 'Обязательно',
  optional: 'По желанию',
  sheetOf: 'Документ {{n}} / {{total}}',
  whatToPut: 'Что сюда вложить',
};
const tr: Copy = {
  open: 'Klasörü yazdır',
  title: 'Belge klasörüm',
  intro: 'Basılı belge klasörün: kapak sayfası, kontrol listesi ve her belge için bir ayırıcı sayfa. A4 sayfaları bir klasöre yerleştir.',
  print: 'Yazdır',
  back: 'Başvuruya dön',
  loading: 'Yükleniyor…',
  error: 'Klasör açılamadı. Lütfen tekrar dene.',
  empty: 'Henüz belge listesi yok. Hazır olunca burada görünecek.',
  coverTitle: 'Belge klasörü',
  client: 'Müşteri',
  caseNo: 'Başvuru numarası',
  phone: 'Telefon',
  printedOn: 'Yazdırma tarihi',
  checklistTitle: 'Belge listesi',
  progress: 'Kabul edildi: {{done}} / {{total}}',
  accepted: 'Kabul edildi',
  pending: 'Bekliyor',
  required: 'Zorunlu',
  optional: 'İsteğe bağlı',
  sheetOf: 'Belge {{n}} / {{total}}',
  whatToPut: 'Buraya ne konur',
};
const uk: Copy = {
  open: 'Роздрукувати папку',
  title: 'Моя папка з документами',
  intro: 'Ваша друкована папка з документами: титульний аркуш, список і роздільник для кожного документа. Складіть аркуші A4 у папку.',
  print: 'Друк',
  back: 'Назад до заявки',
  loading: 'Завантаження…',
  error: 'Не вдалося відкрити папку. Спробуйте ще раз.',
  empty: 'Списку документів поки немає. Він з’явиться тут, коли буде готовий.',
  coverTitle: 'Папка з документами',
  client: 'Клієнт',
  caseNo: 'Номер заявки',
  phone: 'Телефон',
  printedOn: 'Дата друку',
  checklistTitle: 'Список документів',
  progress: 'Прийнято: {{done}} / {{total}}',
  accepted: 'Прийнято',
  pending: 'Очікується',
  required: 'Обов’язково',
  optional: 'За бажанням',
  sheetOf: 'Документ {{n}} / {{total}}',
  whatToPut: 'Що сюди покласти',
};

export const pagesPrintFolder = { az: { printFolder: az }, de: { printFolder: de }, en: { printFolder: en }, ru: { printFolder: ru }, tr: { printFolder: tr }, uk: { printFolder: uk } };
