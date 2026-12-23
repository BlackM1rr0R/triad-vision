/** Voice search on the job board (/jobs). Keys under voiceSearch.*. */
interface Copy {
  start: string;
  stop: string;
  listening: string;
  errors: { denied: string; noSpeech: string; network: string; other: string };
}

const az: Copy = {
  start: 'Səslə axtar',
  stop: 'Dinləməyi dayandır',
  listening: 'Dinlənilir… danışın',
  errors: { denied: 'Mikrofona icazə verilmədi.', noSpeech: 'Səs eşidilmədi. Yenidən cəhd edin.', network: 'Səs tanıma üçün internet lazımdır.', other: 'Səslə axtarış alınmadı.' },
};
const de: Copy = {
  start: 'Per Sprache suchen',
  stop: 'Zuhören beenden',
  listening: 'Ich höre zu… bitte sprechen',
  errors: { denied: 'Zugriff auf das Mikrofon nicht erlaubt.', noSpeech: 'Nichts gehört. Bitte noch einmal versuchen.', network: 'Für die Spracherkennung wird Internet benötigt.', other: 'Die Sprachsuche hat nicht geklappt.' },
};
const en: Copy = {
  start: 'Search by voice',
  stop: 'Stop listening',
  listening: 'Listening… please speak',
  errors: { denied: 'Microphone access was not allowed.', noSpeech: 'No speech heard. Please try again.', network: 'Speech recognition needs an internet connection.', other: 'Voice search did not work.' },
};
const ru: Copy = {
  start: 'Искать голосом',
  stop: 'Остановить запись',
  listening: 'Слушаю… говорите',
  errors: { denied: 'Доступ к микрофону не разрешён.', noSpeech: 'Речь не распознана. Попробуйте ещё раз.', network: 'Для распознавания речи нужен интернет.', other: 'Голосовой поиск не сработал.' },
};
const tr: Copy = {
  start: 'Sesle ara',
  stop: 'Dinlemeyi durdur',
  listening: 'Dinleniyor… konuşun',
  errors: { denied: 'Mikrofon izni verilmedi.', noSpeech: 'Ses duyulmadı. Tekrar deneyin.', network: 'Ses tanıma için internet gerekir.', other: 'Sesli arama çalışmadı.' },
};
const uk: Copy = {
  start: 'Шукати голосом',
  stop: 'Зупинити запис',
  listening: 'Слухаю… говоріть',
  errors: { denied: 'Доступ до мікрофона не дозволено.', noSpeech: 'Мову не розпізнано. Спробуйте ще раз.', network: 'Для розпізнавання мови потрібен інтернет.', other: 'Голосовий пошук не спрацював.' },
};

export const pagesVoiceSearch = { az: { voiceSearch: az }, de: { voiceSearch: de }, en: { voiceSearch: en }, ru: { voiceSearch: ru }, tr: { voiceSearch: tr }, uk: { voiceSearch: uk } };
