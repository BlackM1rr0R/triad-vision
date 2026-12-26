# SEO keyword map (one page per target term)

Source of truth: `server/src/lib/seoKeywordMap.ts` (`HEAD_TERMS`) plus the `keywords` of the career pages
(`server/src/lib/careerPages/content/<lng>.ts`). `server/tests/unit/seoKeywordMap.test.ts` fails when a term is
given to two pages, when a page or guide does not exist, or when a static page / guide title leads with a term
another page owns. This file is the readable copy — regenerate the tables after changing the map.

## Rules

- **Jobs intent** ("… işi", "… vakansiyaları", "… jobs", "вакансии …") → the profession hub `/for/<slug>`; the
  vacancy list `/jobs` owns the generic "vacancies in Germany".
- **Training intent** ("… Ausbildung", "учёба на …") → `/ausbildung/<slug>`; the generic "Ausbildung in Germany"
  → the Ausbildung guide; `/ausbildung` itself → "Ausbildung occupations: duration and pay".
- **Informational head terms** ("Almaniyada sürücü işi 2026", "рабочая виза в Германию", "Blue Card minimum
  salary") → the guide; the tool / check page next to it owns the tool term ("… check", "… calculator",
  "… by profession"). Where two pages share the first words, the longer term decides
  (ru "работа в германии" → `/for-workers`, "работа в германии для азербайджанцев" → the guide).
- **Diploma recognition of a profession** → the profession recognition guide (`anerkennung-<profession>`), not the hub.
- Generic **Blue Card** terms → `/blue-card-check` (check) and the Blue Card guide (conditions); the IT and
  electrician hubs only carry "Blue Card for IT / electricians".

## Changes made (2026-12)

| Competing pages | Change |
| --- | --- |
| `/for/truck-driver` ↔ guide driver-jobs (az "Almaniyada sürücü işi") | hub title → "Almaniyada TIR sürücüsü: vakansiya, alətlər"; the hub's keyword "Almaniyada sürücü işi" → guide |
| `/for/nurse` ↔ guide pflege (de "Pflegekraft in Deutschland", tr "Almanya'da hemşirelik") | hub titles de "Pflege-Jobs in Deutschland: Stellen und Tools", tr "Almanya'da hemşire ilanları: denklik, araçlar" |
| `/ausbildung` ↔ guide ausbildung (all languages) | page title → "Ausbildung occupations: duration and pay" (6 languages) |
| `/anerkennung` ↔ guide anerkennung (az, de, en, tr nearly identical) | page title → recognition **check by profession** |
| `/blue-card-check` ↔ guide blue-card (ru, uk identical) | page title → "… 2026: проверка порога зарплаты" / "перевірка порогу оплати" |
| `/visas` ↔ guide work-visa (az, ru, uk) | page title → "visa **types** and professions" |
| `/for-workers` ↔ guide jobs-azerbaijan (az "Almaniyada iş") | page title → "Almaniyada işçi olmaq: iş, viza, Ausbildung" |
| hubs ↔ Ausbildung pages, cook ↔ hospitality, electrician ↔ IT | 37 shared career keywords resolved (≈80 list entries rewritten to distinct terms) |

Guides are database rows: their titles were not changed (seed texts are insert-only, see `docs/SEO.md` →
"Updating the text of a shipped guide"). If Search Console shows a guide and a page swapping positions for the
same query, fix the page that is not the owner above.

## Keyword tracker

Admin → Sayt → Google axtarış nəticələri → keyword tracker: track the head terms below (max. 50). Each tracked
keyword's owner is `keywordOwner(keyword)` in `seoKeywordMap.ts`; if Search Console's top page for it is another
URL, that is cannibalisation — strengthen the owner (internal links, title) instead of the other page.

## Azerbaijani (az, no prefix)

### Head terms

| Target term | Page | Title (seed / catalogue) |
| --- | --- | --- |
| almaniyada vakansiyalar | `/jobs` | Almaniyada vakansiyalar |
| almaniyada iş | `guide:jobs-azerbaijan` | Almaniyada iş 2026: Azərbaycandan necə getmək olar |
| tlscontact bakı | `guide:visa-appointment-baku` | TLScontact Bakı: Almaniya iş vizası müraciəti 2026 |
| almaniyada iş elanları | `/jobs/germany` | Almaniyada iş elanları və Ausbildung |
| almaniyada işçi olmaq | `/for-workers` | Almaniyada işçi olmaq: iş, viza, Ausbildung |
| almaniyada iş etiketi | `/workplace-etiquette` | Almaniyada iş etiketi: viktorina |
| almaniya iş vizası | `guide:work-visa` | Almaniya iş vizası 2026: addım-addım bələdçi |
| almaniya iş vizası növləri | `/visas` | Almaniya iş vizası növləri və peşələr |
| almaniya iş vizası üçün sənədlər | `guide:visa-documents` | Almaniya iş vizası üçün sənədlər 2026: tam siyahı |
| alman vizası üçün sənəd siyahısı | `/visa-document-checklist` | Alman vizası üçün sənəd siyahısı |
| almaniya ixtisaslı işçi vizası | `guide:skilled-worker-visa` | Almaniya ixtisaslı işçi vizası 2026: § 18a və § 18b |
| almaniyada sürücü işi | `guide:driver-jobs` | Almaniyada sürücü işi 2026: C/CE, kod 95, viza |
| almaniyada tir sürücüsü | `/for/truck-driver` | Almaniyada TIR sürücüsü: vakansiya, alətlər |
| almaniyada tibb bacısı | `/for/nurse` | Almaniyada tibb bacısı: tanınma və işlər |
| almaniyada tibb bacısı işi | `guide:pflege` | Almaniyada tibb bacısı işi (Pflege) 2026: tanınma, viza |
| almaniyada ausbildung | `guide:ausbildung` | Almaniyada Ausbildung 2026: peşə təhsili vizası |
| ausbildung peşələri | `/ausbildung` | Ausbildung peşələri: müddət və aylıq haqq |
| almaniyada diplomun tanınması | `guide:anerkennung` | Almaniyada diplomun tanınması (Anerkennung) 2026 |
| diplomun tanınması yoxlaması | `/anerkennung` | Diplomun tanınması yoxlaması: peşənizə görə |
| almaniya mavi kart | `guide:blue-card` | Almaniya Mavi Kart 2026: minimum maaş və şərtlər |
| mavi kart | `/blue-card-check` | Mavi Kart 2026: minimum maaş həddi yoxlaması |
| chancenkarte xal kalkulyatoru | `/chancenkarte-calculator` | Chancenkarte xal kalkulyatoru 2026 |
| almaniya imkan kartı | `guide:chancenkarte` | Almaniya İmkan Kartı (Chancenkarte) 2026: tam bələdçi |
| almaniya maaş kalkulyatoru | `/salary-calculator` | Almaniya maaş kalkulyatoru 2026: brutto-netto |
| almaniyada maaşlar və vergilər | `guide:salary-net` | Almaniyada maaşlar və vergilər 2026: brutto və netto |
| almaniyada real maaşlar | `/real-salaries` | Almaniyada real maaşlar: peşə və şəhər |
| almaniya şəhərləri | `/cities` | Almaniya şəhərləri: yaşayış xərcləri 2026 |
| almaniyada yaşamaq üçün aylıq xərclər | `guide:living-costs` | Almaniyada yaşamaq üçün aylıq xərclər 2026 |
| almaniyaya ailə birləşməsi | `guide:familiennachzug` | Almaniyaya ailə birləşməsi (Familiennachzug) 2026 |

### Career pages (long tail, `lib/careerPages/content/az.ts`)

| Page | Target terms |
| --- | --- |
| `/for/truck-driver` | Almaniyada sürücü vakansiyaları · Almaniyada TIR sürücüsü · Almaniyada yük maşını sürücüsü vakansiya · Almaniya sürücü vizası · Berufskraftfahrer Almaniya · C/CE kod 95 Almaniya |
| `/for/cook` | Almaniyada aşpaz işi · Almaniyada aşpaz vakansiyaları · Koch Almaniya · Almaniyada mətbəx işi · Almaniyada aşpaz maaşı · Almaniyada aşpaz vakansiyası 2026 |
| `/for/nurse` | Almaniyada tibb bacısı vakansiyaları · Almaniyada tibb bacısı maaşı · Pflegefachkraft Almaniya · tibb bacısı diplomunun tanınması · Almaniya tibb bacısı vizası · Almaniyada xəstəxanada iş |
| `/for/care-worker` | Almaniyada qulluqçu işi · Almaniyada yaşlılara qulluq işi · Altenpflege Almaniya · Pflegehelfer Almaniya · Almaniyada baxıcı vakansiyaları · Almaniyada xəstə baxıcısı |
| `/for/electrician` | Almaniyada elektrik işi · Elektriker Almaniya · Almaniyada elektrik maaşı · Almaniyada elektrik vakansiyaları · Almaniya iş vizası elektrik · Elektroniker Almaniya |
| `/for/construction-worker` | Almaniyada tikinti işi · Almaniyada inşaat işi · Almaniyada qaynaqçı işi · Maurer Almaniya · Almaniyada tikinti işçisi maaşı · Bau iş vizası Almaniya |
| `/for/courier` | Almaniyada kuryer işi · Almaniyada çatdırılma sürücüsü · Kurierfahrer Almaniya · Almaniyada kuryer maaşı · Almaniyada B kateqoriyalı sürücü işi · Almaniyada paket çatdırılması işi |
| `/for/warehouse` | Almaniyada anbar işi · Almaniyada anbardar vakansiyaları · Lagerist Almaniya · Almaniyada forklift sürücüsü · Staplerfahrer Almaniya · Lagerhelfer Almaniya |
| `/for/hospitality` | Almaniyada ofisiant işi · Almaniyada otel işi · Almaniyada restoran işi · Almaniyada otel xidməti işi · Almaniyada otel vakansiyaları · Servicekraft Almaniya |
| `/for/agriculture` | Almaniyada kənd təsərrüfatı işi · Almaniyada mövsümi iş · Almaniyada meyvə yığımı işi · Saisonarbeit Almaniya · Erntehelfer Almaniya · Almaniyada ferma işi |
| `/for/mechatronics` | Almaniyada avtomexanik işi · Kfz-Mechatroniker Almaniya · Almaniyada mexanik maaşı · Almaniyada avtomexanik vakansiyaları · Almaniyada servis işi · mexanik diplomunun tanınması |
| `/for/it-specialist` | Almaniyada IT işi · Almaniyada proqramçı işi · Mavi Kart Almaniya IT · Almaniyada IT vakansiyaları · Almaniyada IT maaşları · Almaniya IT vizası |
| `/ausbildung/pflege` | Pflege Ausbildung Almaniya · Almaniyada tibb bacısı Ausbildung · Pflegefachfrau Ausbildung · Almaniyada qulluq təhsili · Ausbildung Almaniya tibb |
| `/ausbildung/koch` | Koch Ausbildung Almaniya · Almaniyada aşpaz Ausbildung · Almaniyada aşpaz təhsili · Ausbildung Almaniya aşpaz · Koch Ausbildung haqqı |
| `/ausbildung/hotelfach` | Hotelfach Ausbildung Almaniya · Almaniyada otel Ausbildung · Hotelfachmann Ausbildung · Almaniyada otel işi təhsil · Ausbildung Almaniya otel |
| `/ausbildung/mechatroniker` | Kfz-Mechatroniker Ausbildung Almaniya · Almaniyada avtomexanik Ausbildung · Mechatroniker Ausbildung · Almaniyada mexanik təhsili · Ausbildung Almaniya texnika |
| `/ausbildung/elektroniker` | Elektroniker Ausbildung Almaniya · Almaniyada elektrik Ausbildung · Almaniyada elektrik təhsili · Elektroniker Ausbildung haqqı · Ausbildung Almaniya elektrik |
| `/ausbildung/lagerlogistik` | Lagerlogistik Ausbildung Almaniya · Fachkraft für Lagerlogistik · Almaniyada anbar Ausbildung · Almaniyada logistika təhsili · Ausbildung Almaniya anbar |
| `/ausbildung/berufskraftfahrer` | Berufskraftfahrer Ausbildung Almaniya · Almaniyada sürücü Ausbildung · Almaniyada sürücü təhsili · C/CE Ausbildung Almaniya · Ausbildung Almaniya sürücü |

## Russian (/ru)

### Head terms

| Target term | Page | Title (seed / catalogue) |
| --- | --- | --- |
| вакансии в германии | `/jobs` | Вакансии в Германии |
| работа в германии | `/for-workers` | Работа в Германии: для работников |
| работа в германии для азербайджанцев | `guide:jobs-azerbaijan` | Работа в Германии для азербайджанцев 2026 |
| рабочая виза в германию | `guide:work-visa` | Рабочая виза в Германию 2026: документы, сроки, шаги |
| виды рабочих виз в германию | `/visas` | Виды рабочих виз в Германию и профессии |
| документы на рабочую визу в германию | `guide:visa-documents` | Документы на рабочую визу в Германию 2026: список |
| документы на визу в германию | `/visa-document-checklist` | Документы на визу в Германию: чек-лист |
| виза квалифицированного специалиста | `guide:skilled-worker-visa` | Виза квалифицированного специалиста 2026: § 18a и § 18b |
| работа водителем в германии | `guide:driver-jobs` | Работа водителем в Германии 2026: C/CE, код 95, виза |
| водитель в германии | `/for/truck-driver` | Водитель в Германии: инструменты и вакансии |
| медсестра в германии | `/for/nurse` | Медсестра в Германии: признание и работа |
| работа медсестрой в германии | `guide:pflege` | Работа медсестрой в Германии 2026: признание, виза |
| ausbildung в германии | `guide:ausbildung` | Ausbildung в Германии 2026: виза на профобучение |
| профессии ausbildung | `/ausbildung` | Профессии Ausbildung: срок и оплата |
| подтверждение и признание диплома в германии | `/anerkennung` | Подтверждение и признание диплома в Германии |
| признание диплома в германии | `guide:anerkennung` | Признание диплома в Германии 2026: Anerkennung |
| голубая карта ес | `guide:blue-card` | Голубая карта ЕС 2026: минимальная зарплата и условия |
| голубая карта | `/blue-card-check` | Голубая карта 2026: проверка порога зарплаты |
| калькулятор баллов chancenkarte | `/chancenkarte-calculator` | Калькулятор баллов Chancenkarte 2026 |
| карта возможностей | `guide:chancenkarte` | Карта возможностей (Chancenkarte) 2026: баллы и виза |
| калькулятор налогов и зарплаты германия | `/salary-calculator` | Калькулятор налогов и зарплаты Германия 2026 |
| зарплаты в германии | `guide:salary-net` | Зарплаты в Германии 2026: брутто, нетто и налоги |
| реальные зарплаты в германии | `/real-salaries` | Реальные зарплаты в Германии по городам |
| города германии | `/cities` | Города Германии: стоимость жизни 2026 |
| стоимость жизни в германии | `guide:living-costs` | Стоимость жизни в Германии 2026: аренда, еда, транспорт |
| воссоединение семьи в германии | `guide:familiennachzug` | Воссоединение семьи в Германии 2026: супруги и дети |

### Career pages (long tail, `lib/careerPages/content/ru.ts`)

| Page | Target terms |
| --- | --- |
| `/for/truck-driver` | водитель CE в Германии · работа дальнобойщиком в Германии · вакансии водителя CE в Германии · рабочая виза в Германию для водителя · Berufskraftfahrer Германия · код 95 Германия |
| `/for/cook` | работа на кухне в Германии · работа поваром в Германии · вакансии повара в Германии · зарплата повара в Германии · повар в Германию по рабочей визе · Koch Германия |
| `/for/nurse` | медсестра в Германии · вакансии медсестры в Германии · зарплата медсестры в Германии · признание диплома медсестры в Германии · Pflegefachkraft Германия · виза для медсестры в Германию |
| `/for/care-worker` | работа сиделкой в Германии · уход за пожилыми в Германии · Ausbildung по уходу в Германии · вакансии сиделки в Германии · Pflegehelfer Германия · Altenpflege Германия |
| `/for/electrician` | работа электриком в Германии · зарплата электрика в Германии · Elektroniker Германия · вакансии электрика в Германии · рабочая виза в Германию для электрика · голубая карта для электрика |
| `/for/construction-worker` | работа на стройке в Германии · вакансии строителя в Германии · работа сварщиком в Германии · зарплата строителя в Германии · Maurer Германия · рабочая виза в Германию для строителя |
| `/for/courier` | работа курьером в Германии · водитель доставки в Германии · Kurierfahrer Германия · зарплата курьера в Германии · работа водителем категории B в Германии · работа на доставке посылок в Германии |
| `/for/warehouse` | работа на складе в Германии · вакансии кладовщика в Германии · водитель погрузчика в Германии · Lagerist Германия · Staplerfahrer Германия · Lagerhelfer Германия |
| `/for/hospitality` | работа официантом в Германии · работа в отеле в Германии · работа в ресторане в Германии · Hotelfachkraft Германия · вакансии в отелях Германии · Servicekraft Германия |
| `/for/agriculture` | сезонная работа в Германии · работа в сельском хозяйстве в Германии · сбор урожая в Германии · Saisonarbeit Германия · Erntehelfer Германия · работа на ферме в Германии |
| `/for/mechatronics` | работа автомехаником в Германии · Kfz-Mechatroniker Германия · зарплата автомеханика в Германии · вакансии автомеханика в Германии · работа в автосервисе в Германии · признание диплома механика |
| `/for/it-specialist` | работа в IT в Германии · работа программистом в Германии · голубая карта для IT · вакансии IT в Германии · зарплаты в Германии в IT · карта возможностей Германия |
| `/ausbildung/pflege` | Pflegeausbildung для иностранцев · Pflege Ausbildung в Германии · Ausbildung на медсестру в Германии · обучение на медсестру в Германии · Pflegefachfrau Ausbildung · учёба и работа в Германии |
| `/ausbildung/koch` | Ausbildung повара в Германии · учёба на повара в Германии · обучение на повара в Германии · Koch Ausbildung Германия · оплата Ausbildung повара · Kochausbildung для иностранцев |
| `/ausbildung/hotelfach` | Hotelfach Ausbildung в Германии · Ausbildung в отеле в Германии · Hotelfachmann Ausbildung · учёба в отеле в Германии · обучение гостиничному делу в Германии · Hotelfach Ausbildung для иностранцев |
| `/ausbildung/mechatroniker` | Kfz-Mechatroniker Ausbildung Германия · Ausbildung автомеханика в Германии · Mechatroniker Ausbildung · обучение на автомеханика в Германии · Kfz Ausbildung для иностранцев · оплата Ausbildung автомеханика |
| `/ausbildung/elektroniker` | Elektroniker Ausbildung Германия · Ausbildung электрика в Германии · обучение на электрика в Германии · оплата Ausbildung Elektroniker · Elektroniker Ausbildung для иностранцев · учёба на электрика в Германии |
| `/ausbildung/lagerlogistik` | Lagerlogistik Ausbildung Германия · Fachkraft für Lagerlogistik Ausbildung · Ausbildung на складе в Германии · обучение логистике в Германии · оплата Ausbildung на складе · Lagerlogistik Ausbildung для иностранцев |
| `/ausbildung/berufskraftfahrer` | Berufskraftfahrer Ausbildung Германия · Ausbildung водителя в Германии · обучение на водителя в Германии · учёба на водителя CE в Германии · права C/CE в Германии · Berufskraftfahrer Ausbildung для иностранцев |

## German (/de)

### Head terms

| Target term | Page | Title (seed / catalogue) |
| --- | --- | --- |
| stellenangebote in deutschland | `/jobs` | Stellenangebote in Deutschland |
| arbeiten in deutschland | `/for-workers` | Arbeiten in Deutschland: für Fachkräfte |
| arbeitsvisum deutschland | `/visas` | Arbeitsvisum Deutschland: Visumarten |
| lkw-fahrer in deutschland | `/for/truck-driver` | LKW-Fahrer in Deutschland: Tools und Jobs |
| pflege-jobs in deutschland | `/for/nurse` | Pflege-Jobs in Deutschland: Stellen und Tools |
| pflegekraft in deutschland | `guide:pflege` | Pflegekraft in Deutschland 2026: Anerkennung, Visum, Gehalt |
| ausbildung in deutschland | `guide:ausbildung` | Ausbildung in Deutschland 2026: Visum nach § 16a |
| ausbildungsberufe für ausländer | `/ausbildung` | Ausbildungsberufe für Ausländer: Vergütung |
| anerkennung ausländischer abschlüsse | `guide:anerkennung` | Anerkennung ausländischer Abschlüsse 2026: So geht's |
| anerkennungs-check | `/anerkennung` | Anerkennungs-Check: Abschluss nach Beruf |
| blaue karte eu | `guide:blue-card` | Blaue Karte EU 2026: Mindestgehalt, Gehaltsgrenze, Antrag |
| blaue karte gehaltsgrenze | `/blue-card-check` | Blaue Karte Gehaltsgrenze 2026: Gehaltscheck |
| chancenkarte punkterechner | `/chancenkarte-calculator` | Chancenkarte Punkterechner: Punktesystem 2026 |
| chancenkarte | `guide:chancenkarte` | Chancenkarte 2026: Voraussetzungen, Punkte, Antrag |
| brutto netto rechner | `/salary-calculator` | Brutto Netto Rechner 2026 Deutschland |
| familiennachzug nach deutschland | `guide:familiennachzug` | Familiennachzug nach Deutschland 2026: Ehepartner & Kinder |
| fachkräfte aus aserbaidschan einstellen | `guide:employer-azerbaijan` | Fachkräfte aus Aserbaidschan einstellen: Ablauf 2026 |
| berufskraftfahrer aus drittstaaten einstellen | `guide:employer-drivers` | Berufskraftfahrer aus Drittstaaten einstellen 2026 |
| pflegekräfte aus dem ausland einstellen | `guide:employer-nursing` | Pflegekräfte aus dem Ausland einstellen: Leitfaden 2026 |
| azubis aus dem ausland gewinnen | `guide:employer-apprentices` | Azubis aus dem Ausland gewinnen: Leitfaden 2026 |
| beschleunigtes fachkräfteverfahren | `guide:fast-track-81a` | Beschleunigtes Fachkräfteverfahren § 81a: Ablauf 2026 |

### Career pages (long tail, `lib/careerPages/content/de.ts`)

| Page | Target terms |
| --- | --- |
| `/for/truck-driver` | LKW-Fahrer Jobs für Ausländer · Berufskraftfahrer Jobs Deutschland · LKW-Fahrer Visum Deutschland · Berufskraftfahrerqualifikation Code 95 · LKW-Fahrer Stellenangebote Ausland · Führerschein C/CE Umschreibung Aserbaidschan |
| `/for/cook` | Koch Jobs Deutschland für Ausländer · Koch Stellenangebote Ausland · Küchenhilfe Jobs Ausland · Restaurant Jobs Deutschland Ausland · Koch Gehalt Deutschland · Fachkräfteeinwanderung Koch |
| `/for/nurse` | Krankenschwester Jobs Deutschland für Ausländer · Pflegefachkraft Gehalt Deutschland · Anerkennung Pflegeabschluss Ausland · Pflegefachkraft Visum Deutschland · Krankenhaus Jobs Deutschland Ausland · Anerkennung Krankenschwester Aserbaidschan |
| `/for/care-worker` | Altenpflege Jobs Deutschland für Ausländer · Pflegehelfer Jobs Deutschland · Pflegehelfer Visum Deutschland · Altenpfleger Visum Deutschland · Pflegeausbildung Visum § 16a · Pflege Stellenangebote Ausland |
| `/for/electrician` | Elektriker Jobs Deutschland für Ausländer · Elektroniker Stellenangebote Ausland · Elektriker Gehalt Deutschland · Elektriker Stellen für Fachkräfte aus dem Ausland · Arbeitsvisum Elektriker Deutschland · Elektriker Blaue Karte |
| `/for/construction-worker` | Bau Jobs Deutschland für Ausländer · Schweißer Jobs Deutschland · Maurer Jobs Deutschland · Bauarbeiter Gehalt Deutschland · Arbeitsvisum Bau Deutschland · Anerkennung Bauberufe |
| `/for/courier` | Kurierfahrer Jobs Deutschland für Ausländer · Paketzusteller Jobs Deutschland · Kurierfahrer Gehalt Deutschland · Transporterfahrer Stellenangebote · Führerschein Klasse B Umschreibung · Auslieferungsfahrer Visum |
| `/for/warehouse` | Lager Jobs Deutschland für Ausländer · Lagerist Visum Deutschland · Staplerfahrer Jobs Deutschland · Lagerhelfer Jobs Ausland · Lagerarbeiter Gehalt Deutschland · Lagerist Stellenangebote Ausland |
| `/for/hospitality` | Kellner Jobs Deutschland für Ausländer · Hotel Jobs Deutschland Ausland · Gastronomie Stellenangebote Ausland · Hotelfachkraft Jobs Ausland · Hotel Stellenangebote Deutschland · Servicekraft Visum Deutschland |
| `/for/agriculture` | Landwirtschaft Jobs Deutschland für Ausländer · Saisonarbeit Deutschland · Erntehelfer Jobs Deutschland · Saisonarbeit Visum Deutschland · Erntehelfer Stellenangebote Ausland · Bauernhof Jobs Deutschland Ausland |
| `/for/mechatronics` | Kfz-Mechatroniker Jobs Deutschland für Ausländer · Kfz-Mechaniker Stellenangebote Ausland · Mechaniker Gehalt Deutschland · Kfz-Mechatroniker Visum Deutschland · Werkstatt Jobs Deutschland Ausland · Anerkennung Mechaniker Abschluss |
| `/for/it-specialist` | IT Jobs Deutschland für Ausländer · Softwareentwickler Jobs Deutschland Ausland · Blaue Karte IT Deutschland · IT Fachkräfte Visum Deutschland · IT Gehalt Deutschland · IT Visum Deutschland |
| `/ausbildung/pflege` | Pflegeausbildung für Ausländer · Pflegefachfrau Ausbildung Visum · Ausbildung Pflege Ausland · Pflegeausbildung Vergütung · Pflegeausbildung Deutschland Aserbaidschan |
| `/ausbildung/koch` | Ausbildung Koch für Ausländer · Kochausbildung Visum · Koch Ausbildung Vergütung · Ausbildung Koch Deutschland Ausland · Kochausbildung Deutschland |
| `/ausbildung/hotelfach` | Ausbildung Hotelfach für Ausländer · Hotelfachmann Ausbildung Visum · Hotelfach Ausbildung Vergütung · Ausbildung Hotel Deutschland Ausland · Hotelfachfrau Ausbildung Deutschland |
| `/ausbildung/mechatroniker` | Kfz-Mechatroniker Ausbildung für Ausländer · Kfz-Mechatroniker Ausbildung Visum · Mechatroniker Ausbildung · Kfz Ausbildung Vergütung · Ausbildung Kfz Deutschland Ausland |
| `/ausbildung/elektroniker` | Elektroniker Ausbildung für Ausländer · Elektriker Ausbildung Visum · Elektroniker Ausbildung Vergütung · Ausbildung Elektroniker Deutschland Ausland · Elektroniker für Energie- und Gebäudetechnik |
| `/ausbildung/lagerlogistik` | Ausbildung Lagerlogistik für Ausländer · Fachkraft für Lagerlogistik Ausbildung · Lagerlogistik Ausbildung Visum · Logistik Ausbildung Deutschland Ausland · Lagerlogistik Ausbildung Vergütung |
| `/ausbildung/berufskraftfahrer` | Berufskraftfahrer Ausbildung für Ausländer · LKW-Fahrer Ausbildung Visum · Berufskraftfahrer Ausbildung Vergütung · Ausbildung LKW-Fahrer Deutschland Ausland · Führerschein C/CE Ausbildung |

## English (/en)

### Head terms

| Target term | Page | Title (seed / catalogue) |
| --- | --- | --- |
| jobs in germany | `/jobs` | Jobs in Germany |
| work in germany | `/for-workers` | Work in Germany: for workers and trainees |
| germany work visa | `guide:work-visa` | Germany work visa 2026: requirements, routes, steps |
| german work visa types | `/visas` | German work visa types and professions |
| truck driver jobs in germany | `guide:driver-jobs` | Truck driver jobs in Germany 2026: CE licence, Code 95 |
| truck driver in germany | `/for/truck-driver` | Truck driver in Germany: tools and jobs |
| nurse in germany | `/for/nurse` | Nurse in Germany: recognition and jobs |
| nursing jobs in germany | `guide:pflege` | Nursing jobs in Germany 2026: Recognition, Visa, Pay |
| ausbildung in germany | `guide:ausbildung` | Ausbildung in Germany 2026: Vocational Training Visa |
| ausbildung occupations | `/ausbildung` | Ausbildung occupations: duration and pay |
| diploma recognition in germany | `guide:anerkennung` | Diploma recognition in Germany 2026: Anerkennung guide |
| diploma recognition check | `/anerkennung` | Diploma recognition check by profession |
| eu blue card germany | `guide:blue-card` | EU Blue Card Germany 2026: Minimum Salary, Requirements |
| eu blue card salary threshold | `/blue-card-check` | EU Blue Card salary threshold 2026 check |
| opportunity card points calculator | `/chancenkarte-calculator` | Opportunity Card points calculator 2026 |
| germany opportunity card | `guide:chancenkarte` | Germany Opportunity Card 2026: Points, Rules, Visa |
| salary calculator germany | `/salary-calculator` | Salary calculator Germany 2026: gross to net |
| cost of living in german cities | `/cities` | Cost of living in German cities 2026 |
| family reunification in germany | `guide:familiennachzug` | Family reunification in Germany 2026: spouses & children |
| hire skilled workers from azerbaijan | `guide:employer-azerbaijan` | Hire skilled workers from Azerbaijan: a 2026 guide |

### Career pages (long tail, `lib/careerPages/content/en.ts`)

| Page | Target terms |
| --- | --- |
| `/for/truck-driver` | truck driver jobs Germany · HGV driver jobs Germany · truck driver visa Germany · Berufskraftfahrer Germany · code 95 Germany · lorry driver vacancies Germany |
| `/for/cook` | cook jobs Germany · chef jobs Germany · Koch Germany · kitchen jobs Germany · cook salary Germany · cook work visa Germany |
| `/for/nurse` | nurse jobs Germany · nurse salary Germany · Pflegefachkraft Germany · recognition of nursing qualification Germany · nurse visa Germany · hospital jobs Germany for foreigners |
| `/for/care-worker` | care worker jobs Germany · elderly care jobs Germany · Altenpflege Germany · Pflegehelfer Germany · care worker vacancies Germany · caregiver visa Germany |
| `/for/electrician` | electrician jobs Germany · Elektriker Germany · electrician salary Germany · electrician vacancies Germany · work visa electrician Germany · Elektroniker Germany |
| `/for/construction-worker` | construction jobs Germany · welder jobs Germany · bricklayer jobs Germany · Maurer Germany · construction worker salary Germany · construction work visa Germany |
| `/for/courier` | courier jobs Germany · delivery driver jobs Germany · Kurierfahrer Germany · courier salary Germany · van driver jobs Germany · parcel delivery jobs Germany |
| `/for/warehouse` | warehouse jobs Germany · warehouse worker visa Germany · Lagerist Germany · forklift driver jobs Germany · Staplerfahrer Germany · Lagerhelfer Germany |
| `/for/hospitality` | waiter jobs Germany · hotel jobs Germany · restaurant jobs Germany for foreigners · Hotelfachkraft Germany · hotel vacancies Germany · Servicekraft Germany |
| `/for/agriculture` | agriculture jobs Germany · seasonal work Germany · fruit picking jobs Germany · Saisonarbeit Germany · Erntehelfer Germany · farm jobs Germany for foreigners |
| `/for/mechatronics` | car mechanic jobs Germany · Kfz-Mechatroniker Germany · mechanic salary Germany · car mechanic vacancies Germany · auto service jobs Germany · recognition of mechanic qualification Germany |
| `/for/it-specialist` | IT jobs Germany · software developer jobs Germany · Blue Card Germany IT · IT vacancies Germany for foreigners · IT salary Germany · IT visa Germany |
| `/ausbildung/pflege` | Pflege Ausbildung Germany · nursing Ausbildung Germany · Pflegefachfrau Ausbildung · care training Germany for foreigners · Ausbildung Germany nursing |
| `/ausbildung/koch` | Koch Ausbildung Germany · cook Ausbildung Germany · chef training Germany · Ausbildung Germany cook · Koch Ausbildung pay |
| `/ausbildung/hotelfach` | Hotelfach Ausbildung Germany · hotel Ausbildung Germany · Hotelfachmann Ausbildung · hotel training Germany for foreigners · Ausbildung Germany hotel |
| `/ausbildung/mechatroniker` | Kfz-Mechatroniker Ausbildung Germany · car mechanic Ausbildung Germany · Mechatroniker Ausbildung · mechanic training Germany · Ausbildung Germany technical |
| `/ausbildung/elektroniker` | Elektroniker Ausbildung Germany · electrician Ausbildung Germany · electrician training Germany · Elektroniker Ausbildung pay · Ausbildung Germany electrician |
| `/ausbildung/lagerlogistik` | Lagerlogistik Ausbildung Germany · Fachkraft für Lagerlogistik Ausbildung · warehouse Ausbildung Germany · logistics training Germany · Ausbildung Germany warehouse |
| `/ausbildung/berufskraftfahrer` | Berufskraftfahrer Ausbildung Germany · truck driver Ausbildung Germany · driver training Germany · C/CE Ausbildung Germany · Ausbildung Germany driver |

## Turkish (/tr)

### Head terms

| Target term | Page | Title (seed / catalogue) |
| --- | --- | --- |
| almanya'da iş ilanları | `/jobs` | Almanya'da iş ilanları |
| almanya'da iş | `/for-workers` | Almanya'da iş: çalışanlar ve adaylar için |
| almanya'da iş yeri görgü kuralları | `/workplace-etiquette` | Almanya’da iş yeri görgü kuralları: test |
| azerbaycanlılar için almanya'da iş | `guide:jobs-azerbaijan` | Azerbaycanlılar için Almanya’da iş 2026 |
| almanya çalışma vizesi | `guide:work-visa` | Almanya çalışma vizesi 2026: şartlar, yollar, adımlar |
| almanya çalışma vizesi türleri | `/visas` | Almanya çalışma vizesi türleri ve meslekler |
| almanya çalışma vizesi belgeleri | `guide:visa-documents` | Almanya çalışma vizesi belgeleri 2026: tam liste |
| almanya vizesi belge kontrol listesi | `/visa-document-checklist` | Almanya vizesi belge kontrol listesi |
| almanya'da tır şoförü işi | `guide:driver-jobs` | Almanya’da tır şoförü işi 2026: CE ehliyeti ve Kod 95 |
| almanya'da tır şoförü | `/for/truck-driver` | Almanya'da TIR şoförü: araçlar ve ilanlar |
| almanya'da hemşire ilanları | `/for/nurse` | Almanya'da hemşire ilanları: denklik, araçlar |
| almanya'da hemşirelik | `guide:pflege` | Almanya'da Hemşirelik 2026: Denklik, Vize ve Maaş |
| almanya'da ausbildung | `guide:ausbildung` | Almanya'da Ausbildung (Meslek Eğitimi) 2026 Vizesi |
| ausbildung meslekleri | `/ausbildung` | Ausbildung meslekleri: süre ve ücret |
| almanya'da diploma denkliği | `guide:anerkennung` | Almanya'da Diploma Denkliği (Anerkennung) 2026 |
| almanya diploma denkliği | `/anerkennung` | Almanya diploma denkliği: meslek kontrolü |
| ab mavi kart almanya | `guide:blue-card` | AB Mavi Kart Almanya 2026: Asgari Maaş ve Şartlar |
| ab mavi kart | `/blue-card-check` | AB Mavi Kart 2026 maaş sınırı kontrolü |
| fırsat kartı puan hesaplama | `/chancenkarte-calculator` | Fırsat Kartı puan hesaplama 2026 |
| almanya fırsat kartı | `guide:chancenkarte` | Almanya Fırsat Kartı (Chancenkarte) 2026: Puan ve Başvuru |
| almanya maaş hesaplama | `/salary-calculator` | Almanya maaş hesaplama 2026: brütten nete |
| almanya'da maaşlar | `guide:salary-net` | Almanya’da maaşlar 2026: brüt, net ve vergiler |
| almanya şehirleri | `/cities` | Almanya şehirleri: yaşam maliyeti 2026 |
| almanya'da yaşam maliyeti | `guide:living-costs` | Almanya’da yaşam maliyeti 2026: kira, market, ulaşım |
| almanya aile birleşimi | `guide:familiennachzug` | Almanya Aile Birleşimi 2026: Eş ve Çocuklar İçin Rehber |

### Career pages (long tail, `lib/careerPages/content/tr.ts`)

| Page | Target terms |
| --- | --- |
| `/for/truck-driver` | Almanya’da tır şoförü · Almanya’da şoför işi · Almanya tır şoförü iş ilanları · Almanya şoför vizesi · Berufskraftfahrer Almanya · C/CE kod 95 Almanya |
| `/for/cook` | Almanya’da aşçı · Almanya’da aşçı iş ilanları · Almanya aşçı maaşı · Koch Almanya · Almanya’da mutfak işi · aşçılık diploması denkliği |
| `/for/nurse` | Almanya’da hemşire · Almanya’da hemşirelik işi · Almanya hemşire maaşı · hemşirelik diploması denkliği · Pflegefachkraft Almanya · Almanya hemşire vizesi |
| `/for/care-worker` | Almanya’da yaşlı bakımı işi · Almanya’da hasta bakıcı · Almanya bakıcı iş ilanları · Altenpflege Almanya · Pflegehelfer Almanya · Almanya’da bakım elemanı |
| `/for/electrician` | Almanya’da elektrikçi işi · Elektriker Almanya · Almanya elektrikçi maaşı · elektrik diploması denkliği · Almanya çalışma vizesi elektrikçi · Mavi Kart elektrikçi |
| `/for/construction-worker` | Almanya’da inşaat işi · Almanya inşaat iş ilanları · Almanya’da kaynakçı işi · Almanya inşaat işçisi maaşı · Maurer Almanya · Almanya çalışma vizesi inşaat |
| `/for/courier` | Almanya’da kurye işi · Almanya’da dağıtım şoförü · Kurierfahrer Almanya · Almanya kurye maaşı · Almanya’da B sınıfı şoför işi · Almanya’da kargo dağıtım işi |
| `/for/warehouse` | Almanya’da depo işi · Almanya depo elemanı iş ilanları · Almanya’da forklift operatörü · Lagerist Almanya · Staplerfahrer Almanya · Lagerhelfer Almanya |
| `/for/hospitality` | Almanya’da garson işi · Almanya’da otel işi · Almanya’da restoran işi · Hotelfachkraft Almanya · Almanya otel iş ilanları · Servicekraft Almanya |
| `/for/agriculture` | Almanya’da tarım işi · Almanya’da mevsimlik iş · Almanya’da meyve toplama işi · Saisonarbeit Almanya · Erntehelfer Almanya · Almanya’da çiftlik işi |
| `/for/mechatronics` | Almanya’da oto tamirci işi · Kfz-Mechatroniker Almanya · Almanya oto tamirci maaşı · Almanya oto tamirci iş ilanları · Almanya’da oto servis işi · oto mekanik diploması denkliği |
| `/for/it-specialist` | Almanya’da IT işi · Almanya’da yazılımcı işi · Almanya IT iş ilanları · Blue Card Almanya IT · Almanya IT maaşları · Fırsat Kartı Almanya |
| `/ausbildung/pflege` | Pflegeausbildung yabancılar için · Almanya Pflege Ausbildung · Almanya’da hemşirelik Ausbildung · Pflegefachfrau Ausbildung · Almanya hemşirelik eğitimi ücreti · Almanya’da bakım eğitimi |
| `/ausbildung/koch` | Almanya aşçılık Ausbildung · Koch Ausbildung Almanya · Almanya’da aşçılık okulu · Almanya’da aşçılık eğitimi · Koch Ausbildung ücreti · Kochausbildung yabancılar için |
| `/ausbildung/hotelfach` | Hotelfach Ausbildung Almanya · Almanya otelcilik Ausbildung · Hotelfachmann Ausbildung · Almanya’da otelcilik okulu · Almanya’da otelcilik eğitimi · Hotelfach Ausbildung yabancılar için |
| `/ausbildung/mechatroniker` | Kfz-Mechatroniker Ausbildung Almanya · Almanya oto tamirci Ausbildung · Mechatroniker Ausbildung · Almanya’da oto mekanik eğitimi · Kfz Ausbildung yabancılar için · Kfz Ausbildung ücreti |
| `/ausbildung/elektroniker` | Elektroniker Ausbildung Almanya · Almanya elektrik Ausbildung · Almanya’da elektrikçi eğitimi · Elektroniker Ausbildung ücreti · Elektroniker Ausbildung yabancılar için · Almanya’da elektrik okulu |
| `/ausbildung/lagerlogistik` | Lagerlogistik Ausbildung Almanya · Fachkraft für Lagerlogistik Ausbildung · Almanya depo Ausbildung · Almanya’da lojistik eğitimi · Lagerlogistik Ausbildung ücreti · Lagerlogistik Ausbildung yabancılar için |
| `/ausbildung/berufskraftfahrer` | Berufskraftfahrer Ausbildung Almanya · Almanya şoförlük Ausbildung · Almanya’da CE ehliyet eğitimi · Almanya’da şoförlük eğitimi · C/CE ehliyet Almanya · Berufskraftfahrer Ausbildung yabancılar için |

## Ukrainian (/uk)

### Head terms

| Target term | Page | Title (seed / catalogue) |
| --- | --- | --- |
| вакансії в німеччині | `/jobs` | Вакансії в Німеччині |
| робота в німеччині | `/for-workers` | Робота в Німеччині: для працівників |
| робота в німеччині для азербайджанців | `guide:jobs-azerbaijan` | Робота в Німеччині для азербайджанців 2026 |
| робоча віза до німеччини | `guide:work-visa` | Робоча віза до Німеччини 2026: вимоги, шляхи, кроки |
| види робочих віз до німеччини | `/visas` | Види робочих віз до Німеччини та професії |
| документи на робочу візу до німеччини | `guide:visa-documents` | Документи на робочу візу до Німеччини 2026: список |
| документи на візу до німеччини | `/visa-document-checklist` | Документи на візу до Німеччини |
| робота водієм вантажівки в німеччині | `guide:driver-jobs` | Робота водієм вантажівки в Німеччині 2026: CE, код 95 |
| водій у німеччині | `/for/truck-driver` | Водій у Німеччині: інструменти й вакансії |
| медсестра в німеччині | `/for/nurse` | Медсестра в Німеччині: визнання й робота |
| робота медсестрою в німеччині | `guide:pflege` | Робота медсестрою в Німеччині 2026: визнання, віза |
| ausbildung у німеччині | `guide:ausbildung` | Ausbildung у Німеччині 2026: віза на профнавчання |
| професії ausbildung | `/ausbildung` | Професії Ausbildung: строк і оплата |
| визнання диплома в німеччині | `guide:anerkennung` | Визнання диплома в Німеччині 2026: Anerkennung |
| підтвердження диплома в німеччині | `/anerkennung` | Підтвердження диплома в Німеччині (визнання) |
| блакитна карта єс | `guide:blue-card` | Блакитна карта ЄС 2026: мінімальна зарплата й умови |
| блакитна карта | `/blue-card-check` | Блакитна карта 2026: перевірка порогу оплати |
| калькулятор балів chancenkarte | `/chancenkarte-calculator` | Калькулятор балів Chancenkarte 2026 |
| карта можливостей німеччини | `guide:chancenkarte` | Карта можливостей Німеччини 2026: бали, умови, віза |
| податковий калькулятор німеччини | `/salary-calculator` | Податковий калькулятор Німеччини 2026: нетто |
| зарплати в німеччині | `guide:salary-net` | Зарплати в Німеччині 2026: брутто, нетто й податки |
| міста німеччини | `/cities` | Міста Німеччини: вартість життя 2026 |
| вартість життя в німеччині | `guide:living-costs` | Вартість життя в Німеччині 2026: оренда, їжа, транспорт |

### Career pages (long tail, `lib/careerPages/content/uk.ts`)

| Page | Target terms |
| --- | --- |
| `/for/truck-driver` | вакансії водія вантажівки Німеччина · водій-далекобійник Німеччина · віза водія в Німеччину · Berufskraftfahrer Німеччина · код 95 Німеччина · вакансії водія C/CE Німеччина |
| `/for/cook` | робота кухарем в Німеччині · робота шеф-кухарем Німеччина · Koch Німеччина · робота на кухні Німеччина · зарплата кухаря Німеччина · визнання диплома кухаря Німеччина |
| `/for/nurse` | вакансії медсестри Німеччина · зарплата медсестри Німеччина · Pflegefachkraft Німеччина · визнання диплома медсестри Німеччина · віза медсестри Німеччина · робота в лікарні Німеччина для іноземців |
| `/for/care-worker` | робота доглядальницею в Німеччині · догляд за літніми людьми Німеччина · Altenpflege Німеччина · Pflegehelfer Німеччина · Ausbildung у сфері догляду Німеччина · віза для догляду Німеччина |
| `/for/electrician` | робота електриком в Німеччині · Elektriker Німеччина · зарплата електрика Німеччина · визнання диплома електрика Німеччина · робоча віза електрик Німеччина · Elektroniker Німеччина |
| `/for/construction-worker` | робота в будівництві Німеччина · робота зварювальником Німеччина · робота муляром Німеччина · Maurer Німеччина · зарплата будівельника Німеччина · віза для будівельників Німеччина |
| `/for/courier` | робота кур’єром в Німеччині · робота водієм-доставником Німеччина · Kurierfahrer Німеччина · зарплата кур’єра Німеччина · робота водієм мікроавтобуса Німеччина · доставка посилок робота Німеччина |
| `/for/warehouse` | робота на складі в Німеччині · віза для складських працівників Німеччина · Lagerist Німеччина · робота водієм навантажувача Німеччина · Staplerfahrer Німеччина · Lagerhelfer Німеччина |
| `/for/hospitality` | робота офіціантом в Німеччині · робота в готелі Німеччина · робота в ресторані Німеччина для іноземців · Hotelfachkraft Німеччина · вакансії в готелях Німеччина · Servicekraft Німеччина |
| `/for/agriculture` | робота в сільському господарстві Німеччина · сезонна робота Німеччина · збір фруктів робота Німеччина · Saisonarbeit Німеччина · Erntehelfer Німеччина · робота на фермі Німеччина для іноземців |
| `/for/mechatronics` | робота автомеханіком в Німеччині · Kfz-Mechatroniker Німеччина · зарплата автомеханіка Німеччина · вакансії автомеханіка Німеччина · робота в автосервісі Німеччина · визнання диплома механіка Німеччина |
| `/for/it-specialist` | робота IT в Німеччині · робота програмістом Німеччина · Блакитна карта Німеччина IT · вакансії IT Німеччина для іноземців · зарплата IT Німеччина · віза для IT-фахівців Німеччина |
| `/ausbildung/pflege` | Pflege Ausbildung Німеччина · навчання на медсестру Німеччина · Pflegefachfrau Ausbildung · навчання у сфері догляду Німеччина для іноземців · Ausbildung Німеччина догляд |
| `/ausbildung/koch` | Koch Ausbildung Німеччина · навчання на кухаря Німеччина · навчання шеф-кухаря Німеччина · Ausbildung Німеччина кухар · Koch Ausbildung оплата |
| `/ausbildung/hotelfach` | Hotelfach Ausbildung Німеччина · навчання в готелі Німеччина · Hotelfachmann Ausbildung · готельне навчання Німеччина для іноземців · Ausbildung Німеччина готель |
| `/ausbildung/mechatroniker` | Kfz-Mechatroniker Ausbildung Німеччина · навчання на автомеханіка Німеччина · Mechatroniker Ausbildung · технічне навчання Німеччина · Ausbildung Німеччина техніка |
| `/ausbildung/elektroniker` | Elektroniker Ausbildung Німеччина · навчання на електрика Німеччина · навчання електрика Німеччина · Elektroniker Ausbildung оплата · Ausbildung Німеччина електрик |
| `/ausbildung/lagerlogistik` | Lagerlogistik Ausbildung Німеччина · Fachkraft für Lagerlogistik · складське навчання Німеччина · навчання логістиці Німеччина · Ausbildung Німеччина склад |
| `/ausbildung/berufskraftfahrer` | Berufskraftfahrer Ausbildung Німеччина · навчання водія вантажівки Німеччина · навчання водіїв Німеччина · C/CE Ausbildung Німеччина · Ausbildung Німеччина водій |

