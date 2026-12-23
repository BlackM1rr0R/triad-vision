/**
 * "Bu iş təklifi saxtadır?" (/offer-check): rule-based check of a pasted job offer, all in the browser.
 * All six site languages, loaded per language (?lazy-copy). Keys under offerCheck.*; flag and positive ids come from
 * lib/offerCheck/rules.ts. Never a guarantee: the page says so (note). We do not offer apostille or translation and
 * do not book embassy appointments: nothing here claims it.
 */
type FlagCopy = { title: string; text: string };
interface Copy {
  heroTitle: string;
  heroSubtitle: string;
  label: string;
  placeholder: string;
  privacy: string;
  check: string;
  clear: string;
  emptyHint: string;
  tooShort: string;
  resultTitle: string;
  riskLabel: string;
  levels: { low: string; medium: string; high: string };
  levelText: { low: string; medium: string; high: string };
  severity: { high: string; medium: string; low: string };
  flagsTitle: string;
  noFlags: string;
  positivesTitle: string;
  positives: { contract: string; authority: string; website: string };
  flags: Record<'upfrontPayment' | 'guaranteedVisa' | 'touristVisa' | 'personalPayment' | 'noContract' | 'highSalary' | 'pressure' | 'passportToChat' | 'noGermanNoDocs' | 'freeEverything' | 'chatOnly', FlagCopy>;
  tipsTitle: string;
  tips: string[];
  note: string;
  ask: string;
  askText: string;
  call: string;
  share: string;
  shareText: string;
  copied: string;
}

const az: Copy = {
  heroTitle: 'Bu iş təklifi saxtadır?',
  heroSubtitle: 'WhatsApp, Instagram və ya Telegram-dan gələn iş təklifini yapışdırın. Təhlükə əlamətlərini dərhal göstəririk. Pulsuz, qeydiyyatsız.',
  label: 'İş təklifinin mətni',
  placeholder: 'Mesajı bura yapışdırın…',
  privacy: 'Mətn heç yerə göndərilmir. Yoxlama yalnız sizin telefonunuzda və ya kompüterinizdə aparılır.',
  check: 'Yoxla',
  clear: 'Təmizlə',
  emptyHint: 'Mesajı yapışdırın və “Yoxla” düyməsinə basın. Nəticə burada görünəcək.',
  tooShort: 'Mətn çox qısadır. Mesajın tam mətnini yapışdırın.',
  resultTitle: 'Nəticə',
  riskLabel: 'Risk səviyyəsi',
  levels: { low: 'Aşağı', medium: 'Orta', high: 'Yüksək' },
  levelText: {
    low: 'Bu mətndə tipik təhlükə əlaməti tapılmadı. Yenə də işəgötürəni və müqaviləni yoxlayın.',
    medium: 'Bəzi şübhəli əlamətlər var. Pul göndərməzdən və sənəd verməzdən əvvəl işəgötürəni yoxlayın.',
    high: 'Ciddi təhlükə əlamətləri var. Pul göndərməyin və sənəd şəkillərini yollamayın.',
  },
  severity: { high: 'Ciddi', medium: 'Orta', low: 'Yüngül' },
  flagsTitle: 'Tapılan əlamətlər',
  noFlags: 'Heç bir təhlükə əlaməti tapılmadı.',
  positivesTitle: 'Yaxşı əlamətlər',
  positives: {
    contract: 'Yazılı əmək müqaviləsi (Arbeitsvertrag) xatırlanır.',
    authority: 'Rəsmi qurum və ya diplomun tanınması (Anerkennung) xatırlanır.',
    website: 'Şirkətin saytı və ya rəsmi adı göstərilib.',
  },
  flags: {
    upfrontPayment: { title: 'Müqavilədən əvvəl ödəniş istənir', text: 'Real işəgötürən işə götürmək üçün sizdən pul istəmir. “Viza haqqı”, “qeydiyyat haqqı” və ya avans tələbi çox vaxt fırıldaqdır.' },
    guaranteedVisa: { title: 'Viza zəmanəti və ya “bir neçə günə viza”', text: 'Vizanı səfirlik verir və heç kim zəmanət verə bilməz. Qısa müddətə viza vəd edən təklifə şübhə ilə yanaşın.' },
    touristVisa: { title: 'Turist vizası ilə işləmək', text: 'Turist və ya Schengen vizası ilə Almaniyada işləmək olmaz. İş üçün ayrıca iş vizası lazımdır.' },
    personalPayment: { title: 'Şəxsi karta və ya kriptovalyutaya ödəniş', text: 'Şirkət hesabı əvəzinə şəxsi karta, kriptovalyutaya və ya pul köçürmə xidmətinə ödəniş istəmək fırıldaq əlamətidir.' },
    noContract: { title: 'Müqavilə yoxdur və ya sonraya qalıb', text: 'Yazılı müqavilə və işəgötürənin adı olmadan işə getməyin. Müqavilə yola düşməzdən əvvəl olmalıdır.' },
    highSalary: { title: 'Maaş həddindən artıq yüksəkdir', text: 'İxtisassız işlər üçün 4000 € və ya “net 5000” kimi maaş realdan uzaqdır. Almaniyada bu işlərdə maaş adətən xeyli aşağıdır.' },
    pressure: { title: 'Təcili qərar üçün təzyiq', text: '“Yalnız bu gün”, “son yerlər” kimi sözlər sizi düşünməyə qoymamaq üçündür. Real təklif bir neçə gün gözləyir.' },
    passportToChat: { title: 'Pasport şəklini çata göndərmək tələbi', text: 'Pasportun və ya şəxsiyyət vəsiqəsinin şəklini tanımadığınız adama çatda göndərməyin. Sənəd sui-istifadə oluna bilər.' },
    noGermanNoDocs: { title: 'Dil və sənəd tələb olunmur', text: 'Almaniyada işə qəbul üçün adətən sənədlər və müəyyən dil səviyyəsi lazımdır. “Heç nə lazım deyil” vədi şübhəlidir.' },
    freeEverything: { title: 'Pulsuz bilet və yaşayış, şərt yoxdur', text: 'Bilet və yaşayış işəgötürən tərəfindən ödənilə bilər. Amma şərtlər müqavilədə yazılmalıdır. Şərtsiz “hər şey pulsuz” vədinə inanmayın.' },
    chatOnly: { title: 'Yalnız çat nömrəsi var, şirkət və sayt yoxdur', text: 'Şirkətin adı, ünvanı və saytı olmadan yalnız WhatsApp nömrəsi ilə yazışan təklif yoxlanılmalıdır.' },
  },
  tipsTitle: 'Təhlükəsizlik qaydaları',
  tips: [
    'İşəgötürənin adını, ünvanını və saytını yoxlayın. Şirkət reyestrində axtarın.',
    'Yazılı müqaviləni oxuyub imzalamamış pul göndərməyin.',
    'Pasportun və ya şəxsiyyət vəsiqəsinin şəklini yalnız tanıdığınız və yoxladığınız şirkətə verin.',
    'İş üçün viza yalnız Almaniya səfirliyindən alınır. Heç kim zəmanət verə bilməz.',
    'Şübhə varsa, bizdən soruşun. Məsləhət pulsuzdur.',
  ],
  note: 'Bu avtomatik yoxlamadır, 100% zəmanət deyil. Təhlükə əlaməti tapılmaması təklifin düzgün olduğunu göstərmir.',
  ask: 'Bizə sual verin',
  askText: 'Təklifin düzgün olub-olmadığına əmin deyilsiniz? Bizə yazın, pulsuz baxaq.',
  call: 'Zəng edin',
  share: 'Paylaş',
  shareText: 'Gələn iş təklifinin saxta olub-olmadığını yoxlayın. Mətn heç yerə göndərilmir:',
  copied: 'Link köçürüldü',
};

const de: Copy = {
  heroTitle: 'Ist dieses Jobangebot unseriös?',
  heroSubtitle: 'Fügen Sie ein Jobangebot aus WhatsApp, Instagram oder Telegram ein. Wir zeigen sofort die Warnzeichen. Kostenlos, ohne Anmeldung.',
  label: 'Text des Jobangebots',
  placeholder: 'Nachricht hier einfügen…',
  privacy: 'Der Text wird nirgendwohin gesendet. Die Prüfung läuft nur auf Ihrem Gerät.',
  check: 'Prüfen',
  clear: 'Leeren',
  emptyHint: 'Fügen Sie die Nachricht ein und drücken Sie „Prüfen“. Das Ergebnis erscheint hier.',
  tooShort: 'Der Text ist zu kurz. Fügen Sie die ganze Nachricht ein.',
  resultTitle: 'Ergebnis',
  riskLabel: 'Risikostufe',
  levels: { low: 'Niedrig', medium: 'Mittel', high: 'Hoch' },
  levelText: {
    low: 'In diesem Text wurden keine typischen Warnzeichen gefunden. Prüfen Sie trotzdem Arbeitgeber und Vertrag.',
    medium: 'Es gibt einige verdächtige Zeichen. Prüfen Sie den Arbeitgeber, bevor Sie Geld senden oder Dokumente geben.',
    high: 'Es gibt ernste Warnzeichen. Senden Sie kein Geld und keine Fotos Ihrer Dokumente.',
  },
  severity: { high: 'Ernst', medium: 'Mittel', low: 'Leicht' },
  flagsTitle: 'Gefundene Warnzeichen',
  noFlags: 'Es wurden keine Warnzeichen gefunden.',
  positivesTitle: 'Gute Zeichen',
  positives: {
    contract: 'Ein schriftlicher Arbeitsvertrag wird erwähnt.',
    authority: 'Eine Behörde oder die Anerkennung des Abschlusses wird erwähnt.',
    website: 'Website oder offizieller Firmenname sind angegeben.',
  },
  flags: {
    upfrontPayment: { title: 'Zahlung vor dem Vertrag verlangt', text: 'Seriöse Arbeitgeber verlangen kein Geld für die Einstellung. „Visagebühr“, „Anmeldegebühr“ oder Vorkasse sind oft Betrug.' },
    guaranteedVisa: { title: 'Visum-Garantie oder „Visum in wenigen Tagen“', text: 'Das Visum erteilt die Botschaft, niemand kann es garantieren. Seien Sie bei Versprechen über kurze Fristen misstrauisch.' },
    touristVisa: { title: 'Arbeiten mit Touristenvisum', text: 'Mit einem Touristen- oder Schengen-Visum darf man in Deutschland nicht arbeiten. Für Arbeit braucht man ein eigenes Arbeitsvisum.' },
    personalPayment: { title: 'Zahlung auf Privatkarte oder in Kryptowährung', text: 'Zahlung auf eine Privatkarte, in Krypto oder über Geldtransfer statt auf ein Firmenkonto ist ein typisches Betrugszeichen.' },
    noContract: { title: 'Kein Vertrag oder erst später', text: 'Reisen Sie nicht ohne schriftlichen Vertrag und Arbeitgebernamen. Der Vertrag muss vor der Abreise vorliegen.' },
    highSalary: { title: 'Gehalt unrealistisch hoch', text: '4000 € oder „netto 5000“ für Tätigkeiten ohne Ausbildung ist unrealistisch. Üblich ist in Deutschland deutlich weniger.' },
    pressure: { title: 'Zeitdruck', text: '„Nur heute“ oder „letzte Plätze“ sollen Sie vom Nachdenken abhalten. Ein echtes Angebot kann einige Tage warten.' },
    passportToChat: { title: 'Passfoto per Chat verlangt', text: 'Schicken Sie Fotos von Pass oder Ausweis nicht an Unbekannte im Chat. Die Dokumente können missbraucht werden.' },
    noGermanNoDocs: { title: 'Weder Deutsch noch Dokumente nötig', text: 'In Deutschland braucht man meist Unterlagen und ein bestimmtes Sprachniveau. „Es ist nichts nötig“ ist verdächtig.' },
    freeEverything: { title: 'Gratis Flug und Unterkunft ohne Bedingungen', text: 'Flug und Wohnung kann der Arbeitgeber zahlen. Die Bedingungen müssen aber im Vertrag stehen. Glauben Sie nicht an „alles gratis“ ohne Bedingungen.' },
    chatOnly: { title: 'Nur Chat-Nummer, keine Firma, keine Website', text: 'Ein Angebot ohne Firmennamen, Adresse und Website, nur per WhatsApp, sollten Sie genau prüfen.' },
  },
  tipsTitle: 'Sicherheitstipps',
  tips: [
    'Prüfen Sie Name, Adresse und Website des Arbeitgebers. Suchen Sie die Firma im Handelsregister.',
    'Senden Sie kein Geld, bevor Sie den schriftlichen Vertrag gelesen haben.',
    'Geben Sie Pass- oder Ausweisfotos nur einer Firma, die Sie kennen und geprüft haben.',
    'Ein Arbeitsvisum erteilt nur die Deutsche Botschaft. Niemand kann es garantieren.',
    'Bei Zweifeln fragen Sie uns. Die Beratung ist kostenlos.',
  ],
  note: 'Dies ist eine automatische Prüfung, keine 100%-Garantie. Wenn keine Warnzeichen gefunden werden, heißt das nicht, dass das Angebot seriös ist.',
  ask: 'Fragen Sie uns',
  askText: 'Unsicher, ob das Angebot echt ist? Schreiben Sie uns, wir schauen kostenlos darauf.',
  call: 'Anrufen',
  share: 'Teilen',
  shareText: 'Prüfen Sie, ob ein Jobangebot unseriös ist. Der Text wird nirgendwohin gesendet:',
  copied: 'Link kopiert',
};

const en: Copy = {
  heroTitle: 'Is this job offer fake?',
  heroSubtitle: 'Paste a job offer from WhatsApp, Instagram or Telegram. We show the warning signs right away. Free, no sign-up.',
  label: 'Text of the job offer',
  placeholder: 'Paste the message here…',
  privacy: 'The text is not sent anywhere. The check runs only on your own device.',
  check: 'Check',
  clear: 'Clear',
  emptyHint: 'Paste the message and press “Check”. The result will appear here.',
  tooShort: 'The text is too short. Paste the whole message.',
  resultTitle: 'Result',
  riskLabel: 'Risk level',
  levels: { low: 'Low', medium: 'Medium', high: 'High' },
  levelText: {
    low: 'No typical warning signs were found in this text. Still check the employer and the contract.',
    medium: 'There are some suspicious signs. Check the employer before you send money or hand over documents.',
    high: 'There are serious warning signs. Do not send money and do not send photos of your documents.',
  },
  severity: { high: 'Serious', medium: 'Medium', low: 'Minor' },
  flagsTitle: 'Warning signs found',
  noFlags: 'No warning signs were found.',
  positivesTitle: 'Good signs',
  positives: {
    contract: 'A written employment contract (Arbeitsvertrag) is mentioned.',
    authority: 'An official body or recognition of your diploma (Anerkennung) is mentioned.',
    website: 'A company website or official name is given.',
  },
  flags: {
    upfrontPayment: { title: 'Payment is requested before a contract', text: 'A real employer does not ask you for money to hire you. A “visa fee”, “registration fee” or advance payment is often a scam.' },
    guaranteedVisa: { title: 'Guaranteed visa or “visa in a few days”', text: 'The embassy decides on a visa and nobody can guarantee it. Be wary of offers promising a visa in a short time.' },
    touristVisa: { title: 'Working on a tourist visa', text: 'You may not work in Germany on a tourist or Schengen visa. Work needs its own work visa.' },
    personalPayment: { title: 'Payment to a personal card or crypto', text: 'Asking for payment to a personal card, crypto or a money transfer instead of a company account is a typical scam sign.' },
    noContract: { title: 'No contract, or only later', text: 'Do not travel without a written contract and the employer’s name. The contract must exist before you leave.' },
    highSalary: { title: 'Salary is unrealistically high', text: '4000 € or “net 5000” for unskilled work is not realistic. Pay for such jobs in Germany is usually much lower.' },
    pressure: { title: 'Pressure to decide fast', text: '“Today only” or “last places” are meant to stop you from thinking. A real offer can wait a few days.' },
    passportToChat: { title: 'Passport photos requested in a chat', text: 'Do not send photos of your passport or ID to strangers in a chat. The documents can be misused.' },
    noGermanNoDocs: { title: 'No German and no documents needed', text: 'Hiring in Germany usually needs documents and a certain language level. “Nothing is needed” is suspicious.' },
    freeEverything: { title: 'Free flight and housing with no conditions', text: 'An employer may pay for the flight and housing, but the conditions must be in the contract. Do not trust “everything free” with no conditions.' },
    chatOnly: { title: 'Only a chat number, no company, no website', text: 'An offer with no company name, address or website, only a WhatsApp number, needs a careful check.' },
  },
  tipsTitle: 'Safety tips',
  tips: [
    'Check the employer’s name, address and website. Look the company up in the business register.',
    'Do not send money before you have read the written contract.',
    'Give passport or ID photos only to a company you know and have checked.',
    'A work visa is issued only by the German embassy. Nobody can guarantee it.',
    'If in doubt, ask us. The advice is free.',
  ],
  note: 'This is an automatic check, not a 100% guarantee. Finding no warning signs does not prove the offer is genuine.',
  ask: 'Ask us a question',
  askText: 'Not sure the offer is genuine? Write to us and we will take a free look.',
  call: 'Call us',
  share: 'Share',
  shareText: 'Check whether a job offer is fake. The text is not sent anywhere:',
  copied: 'Link copied',
};

const ru: Copy = {
  heroTitle: 'Это предложение о работе поддельное?',
  heroSubtitle: 'Вставьте предложение о работе из WhatsApp, Instagram или Telegram. Мы сразу покажем признаки обмана. Бесплатно, без регистрации.',
  label: 'Текст предложения о работе',
  placeholder: 'Вставьте сообщение сюда…',
  privacy: 'Текст никуда не отправляется. Проверка идёт только на вашем устройстве.',
  check: 'Проверить',
  clear: 'Очистить',
  emptyHint: 'Вставьте сообщение и нажмите «Проверить». Результат появится здесь.',
  tooShort: 'Текст слишком короткий. Вставьте сообщение целиком.',
  resultTitle: 'Результат',
  riskLabel: 'Уровень риска',
  levels: { low: 'Низкий', medium: 'Средний', high: 'Высокий' },
  levelText: {
    low: 'Типичных признаков обмана в тексте не найдено. Всё равно проверьте работодателя и договор.',
    medium: 'Есть подозрительные признаки. Проверьте работодателя, прежде чем отправлять деньги и документы.',
    high: 'Есть серьёзные признаки обмана. Не отправляйте деньги и фото документов.',
  },
  severity: { high: 'Серьёзно', medium: 'Средне', low: 'Слабо' },
  flagsTitle: 'Найденные признаки',
  noFlags: 'Признаков обмана не найдено.',
  positivesTitle: 'Хорошие признаки',
  positives: {
    contract: 'Упомянут письменный трудовой договор (Arbeitsvertrag).',
    authority: 'Упомянуты официальный орган или признание диплома (Anerkennung).',
    website: 'Указан сайт или официальное название компании.',
  },
  flags: {
    upfrontPayment: { title: 'Просят оплату до договора', text: 'Настоящий работодатель не просит денег за приём на работу. «Оплата визы», «регистрационный взнос» или аванс часто означают обман.' },
    guaranteedVisa: { title: 'Гарантия визы или «виза за несколько дней»', text: 'Визу выдаёт посольство, и гарантировать её никто не может. Относитесь с подозрением к обещаниям визы в короткий срок.' },
    touristVisa: { title: 'Работа по туристической визе', text: 'С туристической или шенгенской визой работать в Германии нельзя. Для работы нужна отдельная рабочая виза.' },
    personalPayment: { title: 'Оплата на личную карту или в криптовалюте', text: 'Просьба платить на личную карту, в криптовалюте или через денежный перевод вместо счёта компании — типичный признак обмана.' },
    noContract: { title: 'Договора нет или он «потом»', text: 'Не выезжайте без письменного договора и названия работодателя. Договор должен быть до отъезда.' },
    highSalary: { title: 'Слишком высокая зарплата', text: '4000 € или «нетто 5000» для работы без квалификации нереалистичны. В Германии на такой работе платят заметно меньше.' },
    pressure: { title: 'Давление и спешка', text: '«Только сегодня» и «последние места» нужны, чтобы вы не успели подумать. Настоящее предложение подождёт несколько дней.' },
    passportToChat: { title: 'Просят фото паспорта в чат', text: 'Не отправляйте фото паспорта или удостоверения незнакомым людям в чате. Документами могут воспользоваться во вред вам.' },
    noGermanNoDocs: { title: 'Не нужны ни язык, ни документы', text: 'Для работы в Германии обычно нужны документы и определённый уровень языка. «Ничего не нужно» вызывает подозрение.' },
    freeEverything: { title: 'Бесплатные билет и жильё без условий', text: 'Работодатель может оплатить перелёт и жильё, но условия должны быть в договоре. Не верьте обещанию «всё бесплатно» без условий.' },
    chatOnly: { title: 'Только номер в мессенджере, нет компании и сайта', text: 'Предложение без названия компании, адреса и сайта, только с номером WhatsApp, нужно проверить тщательно.' },
  },
  tipsTitle: 'Правила безопасности',
  tips: [
    'Проверьте название, адрес и сайт работодателя. Найдите компанию в торговом реестре.',
    'Не отправляйте деньги, пока не прочитали письменный договор.',
    'Давайте фото паспорта только компании, которую знаете и проверили.',
    'Рабочую визу выдаёт только посольство Германии. Гарантировать её никто не может.',
    'Если сомневаетесь, спросите нас. Консультация бесплатна.',
  ],
  note: 'Это автоматическая проверка, а не гарантия на 100%. Если признаков обмана не найдено, это не доказывает, что предложение настоящее.',
  ask: 'Задать нам вопрос',
  askText: 'Не уверены, что предложение настоящее? Напишите нам, мы бесплатно посмотрим.',
  call: 'Позвонить',
  share: 'Поделиться',
  shareText: 'Проверьте, не поддельное ли предложение о работе. Текст никуда не отправляется:',
  copied: 'Ссылка скопирована',
};

const tr: Copy = {
  heroTitle: 'Bu iş teklifi sahte mi?',
  heroSubtitle: 'WhatsApp, Instagram veya Telegram’dan gelen iş teklifini yapıştır. Tehlike işaretlerini hemen gösteririz. Ücretsiz, kayıtsız.',
  label: 'İş teklifinin metni',
  placeholder: 'Mesajı buraya yapıştır…',
  privacy: 'Metin hiçbir yere gönderilmez. Kontrol yalnızca kendi cihazında yapılır.',
  check: 'Kontrol et',
  clear: 'Temizle',
  emptyHint: 'Mesajı yapıştır ve “Kontrol et” düğmesine bas. Sonuç burada görünecek.',
  tooShort: 'Metin çok kısa. Mesajın tamamını yapıştır.',
  resultTitle: 'Sonuç',
  riskLabel: 'Risk düzeyi',
  levels: { low: 'Düşük', medium: 'Orta', high: 'Yüksek' },
  levelText: {
    low: 'Bu metinde tipik bir tehlike işareti bulunmadı. Yine de işvereni ve sözleşmeyi kontrol et.',
    medium: 'Bazı şüpheli işaretler var. Para göndermeden ve belge vermeden önce işvereni kontrol et.',
    high: 'Ciddi tehlike işaretleri var. Para gönderme ve belgelerinin fotoğrafını yollama.',
  },
  severity: { high: 'Ciddi', medium: 'Orta', low: 'Hafif' },
  flagsTitle: 'Bulunan işaretler',
  noFlags: 'Hiçbir tehlike işareti bulunmadı.',
  positivesTitle: 'İyi işaretler',
  positives: {
    contract: 'Yazılı iş sözleşmesi (Arbeitsvertrag) anılıyor.',
    authority: 'Resmi bir kurum veya diploma denkliği (Anerkennung) anılıyor.',
    website: 'Şirketin web sitesi veya resmi adı verilmiş.',
  },
  flags: {
    upfrontPayment: { title: 'Sözleşmeden önce ödeme isteniyor', text: 'Gerçek bir işveren işe almak için senden para istemez. “Vize ücreti”, “kayıt ücreti” veya peşin ödeme çoğu zaman dolandırıcılıktır.' },
    guaranteedVisa: { title: 'Vize garantisi veya “birkaç günde vize”', text: 'Vizeyi büyükelçilik verir, kimse garanti edemez. Kısa sürede vize vadeden tekliflere şüpheyle yaklaş.' },
    touristVisa: { title: 'Turist vizesiyle çalışma', text: 'Turist veya Schengen vizesiyle Almanya’da çalışılamaz. Çalışmak için ayrı bir çalışma vizesi gerekir.' },
    personalPayment: { title: 'Kişisel karta veya kriptoya ödeme', text: 'Şirket hesabı yerine kişisel karta, kriptoya veya para transferine ödeme istemek dolandırıcılık işaretidir.' },
    noContract: { title: 'Sözleşme yok veya sonraya kalmış', text: 'Yazılı sözleşme ve işveren adı olmadan yola çıkma. Sözleşme gitmeden önce elinde olmalı.' },
    highSalary: { title: 'Maaş gerçekçi olmayacak kadar yüksek', text: 'Niteliksiz işler için 4000 € veya “net 5000” gerçekçi değil. Almanya’da bu işlerde maaş genelde çok daha düşüktür.' },
    pressure: { title: 'Acele karar için baskı', text: '“Sadece bugün” veya “son kontenjan” gibi sözler düşünmeni engellemek içindir. Gerçek bir teklif birkaç gün bekler.' },
    passportToChat: { title: 'Pasaport fotoğrafı sohbetten isteniyor', text: 'Pasaport veya kimlik fotoğrafını sohbette tanımadığın birine gönderme. Belgeler kötüye kullanılabilir.' },
    noGermanNoDocs: { title: 'Dil ve belge gerekmiyor', text: 'Almanya’da işe alım için genelde belgeler ve belli bir dil düzeyi gerekir. “Hiçbir şey gerekmez” şüphelidir.' },
    freeEverything: { title: 'Şartsız ücretsiz bilet ve konaklama', text: 'Bilet ve konaklamayı işveren ödeyebilir ama şartlar sözleşmede yazmalı. Şartsız “her şey bedava” sözüne inanma.' },
    chatOnly: { title: 'Sadece sohbet numarası var, şirket ve site yok', text: 'Şirket adı, adres ve web sitesi olmadan yalnızca WhatsApp numarasıyla gelen teklif dikkatle kontrol edilmeli.' },
  },
  tipsTitle: 'Güvenlik kuralları',
  tips: [
    'İşverenin adını, adresini ve web sitesini kontrol et. Şirketi ticaret sicilinde ara.',
    'Yazılı sözleşmeyi okumadan para gönderme.',
    'Pasaport veya kimlik fotoğrafını yalnızca tanıdığın ve kontrol ettiğin şirkete ver.',
    'Çalışma vizesini yalnızca Almanya büyükelçiliği verir. Kimse garanti edemez.',
    'Şüphen varsa bize sor. Danışmanlık ücretsizdir.',
  ],
  note: 'Bu otomatik bir kontroldür, %100 garanti değildir. Tehlike işareti bulunmaması teklifin gerçek olduğunu kanıtlamaz.',
  ask: 'Bize soru sor',
  askText: 'Teklifin gerçek olduğundan emin değil misin? Bize yaz, ücretsiz bakalım.',
  call: 'Ara',
  share: 'Paylaş',
  shareText: 'Bir iş teklifinin sahte olup olmadığını kontrol et. Metin hiçbir yere gönderilmez:',
  copied: 'Bağlantı kopyalandı',
};

const uk: Copy = {
  heroTitle: 'Ця пропозиція роботи підроблена?',
  heroSubtitle: 'Вставте пропозицію роботи з WhatsApp, Instagram або Telegram. Ми одразу покажемо ознаки шахрайства. Безкоштовно, без реєстрації.',
  label: 'Текст пропозиції роботи',
  placeholder: 'Вставте повідомлення сюди…',
  privacy: 'Текст нікуди не надсилається. Перевірка відбувається лише на вашому пристрої.',
  check: 'Перевірити',
  clear: 'Очистити',
  emptyHint: 'Вставте повідомлення й натисніть «Перевірити». Результат з’явиться тут.',
  tooShort: 'Текст надто короткий. Вставте повідомлення повністю.',
  resultTitle: 'Результат',
  riskLabel: 'Рівень ризику',
  levels: { low: 'Низький', medium: 'Середній', high: 'Високий' },
  levelText: {
    low: 'Типових ознак шахрайства в тексті не знайдено. Усе одно перевірте роботодавця й договір.',
    medium: 'Є підозрілі ознаки. Перевірте роботодавця, перш ніж надсилати гроші чи документи.',
    high: 'Є серйозні ознаки шахрайства. Не надсилайте гроші й фото документів.',
  },
  severity: { high: 'Серйозно', medium: 'Середньо', low: 'Слабко' },
  flagsTitle: 'Знайдені ознаки',
  noFlags: 'Ознак шахрайства не знайдено.',
  positivesTitle: 'Добрі ознаки',
  positives: {
    contract: 'Згадано письмовий трудовий договір (Arbeitsvertrag).',
    authority: 'Згадано офіційний орган або визнання диплома (Anerkennung).',
    website: 'Вказано сайт або офіційну назву компанії.',
  },
  flags: {
    upfrontPayment: { title: 'Просять оплату до договору', text: 'Справжній роботодавець не просить грошей за прийом на роботу. «Оплата візи», «реєстраційний внесок» чи аванс часто означають шахрайство.' },
    guaranteedVisa: { title: 'Гарантія візи або «віза за кілька днів»', text: 'Візу видає посольство, і гарантувати її ніхто не може. Ставтеся з підозрою до обіцянок візи за короткий строк.' },
    touristVisa: { title: 'Робота за туристичною візою', text: 'З туристичною чи шенгенською візою працювати в Німеччині не можна. Для роботи потрібна окрема робоча віза.' },
    personalPayment: { title: 'Оплата на особисту картку або в криптовалюті', text: 'Прохання платити на особисту картку, в криптовалюті чи через грошовий переказ замість рахунку компанії — типова ознака шахрайства.' },
    noContract: { title: 'Договору немає або він «потім»', text: 'Не їдьте без письмового договору й назви роботодавця. Договір має бути до від’їзду.' },
    highSalary: { title: 'Надто висока зарплата', text: '4000 € чи «нетто 5000» за роботу без кваліфікації нереалістичні. У Німеччині на такій роботі платять помітно менше.' },
    pressure: { title: 'Тиск і поспіх', text: '«Лише сьогодні» та «останні місця» потрібні, щоб ви не встигли подумати. Справжня пропозиція почекає кілька днів.' },
    passportToChat: { title: 'Просять фото паспорта в чат', text: 'Не надсилайте фото паспорта чи посвідчення незнайомим людям у чаті. Документами можуть скористатися вам на шкоду.' },
    noGermanNoDocs: { title: 'Не потрібні ні мова, ні документи', text: 'Для роботи в Німеччині зазвичай потрібні документи й певний рівень мови. «Нічого не потрібно» викликає підозру.' },
    freeEverything: { title: 'Безкоштовні квиток і житло без умов', text: 'Роботодавець може оплатити переліт і житло, але умови мають бути в договорі. Не вірте обіцянці «усе безкоштовно» без умов.' },
    chatOnly: { title: 'Лише номер у месенджері, немає компанії й сайту', text: 'Пропозицію без назви компанії, адреси й сайту, лише з номером WhatsApp, потрібно ретельно перевірити.' },
  },
  tipsTitle: 'Правила безпеки',
  tips: [
    'Перевірте назву, адресу й сайт роботодавця. Знайдіть компанію в торговому реєстрі.',
    'Не надсилайте гроші, поки не прочитали письмовий договір.',
    'Давайте фото паспорта лише компанії, яку знаєте й перевірили.',
    'Робочу візу видає лише посольство Німеччини. Гарантувати її ніхто не може.',
    'Якщо сумніваєтеся, запитайте нас. Консультація безкоштовна.',
  ],
  note: 'Це автоматична перевірка, а не гарантія на 100%. Якщо ознак шахрайства не знайдено, це не доводить, що пропозиція справжня.',
  ask: 'Поставити нам питання',
  askText: 'Не впевнені, що пропозиція справжня? Напишіть нам, ми безкоштовно подивимося.',
  call: 'Зателефонувати',
  share: 'Поділитися',
  shareText: 'Перевірте, чи не підроблена пропозиція роботи. Текст нікуди не надсилається:',
  copied: 'Посилання скопійовано',
};

export const pagesOfferCheck = { az: { offerCheck: az }, de: { offerCheck: de }, en: { offerCheck: en }, ru: { offerCheck: ru }, tr: { offerCheck: tr }, uk: { offerCheck: uk } };
