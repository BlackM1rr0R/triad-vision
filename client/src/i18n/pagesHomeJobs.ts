// Home hero call-to-actions, the home trust section (numbers, stories, partners) and the job board / vacancy page
// extras (active filter chips, the phone apply bar). Registered by components/home/Hero, components/home/TrustSection,
// pages/jobs/Jobs and pages/jobs/JobDetail. All six site languages.

const az = {
  homeX: {
    hero: { jobs: 'Vakansiyalara bax', apply: 'Müraciət et' },
    trust: {
      eyebrow: 'Bizə niyə güvənirlər',
      title: 'Rəqəmlər, hekayələr və tərəfdaşlar',
      subtitle: 'Almaniyaya gedən işçilərimizin sözləri və birlikdə işlədiyimiz alman şirkətləri.',
      stories: 'Uğur hekayələri',
      allStories: 'Bütün hekayələr',
      partners: 'Tərəfdaşlarımız',
      allPartners: 'Bütün tərəfdaşlar',
      months: 'Viza müddəti: {{count}} ay',
    },
    job: { apply: 'Müraciət et', applyBar: 'Bu vakansiyaya müraciət edin' },
    filters: { active: 'Seçilmiş filtrlər', remove: '{{label}} filtrini sil' },
  },
};

type Copy = typeof az;

const de: Copy = {
  homeX: {
    hero: { jobs: 'Stellen ansehen', apply: 'Jetzt bewerben' },
    trust: {
      eyebrow: 'Warum man uns vertraut',
      title: 'Zahlen, Geschichten und Partner',
      subtitle: 'Die Worte unserer Fachkräfte in Deutschland und die deutschen Unternehmen, mit denen wir arbeiten.',
      stories: 'Erfolgsgeschichten',
      allStories: 'Alle Geschichten',
      partners: 'Unsere Partner',
      allPartners: 'Alle Partner',
      months: 'Bis zum Visum: {{count}} Mon.',
    },
    job: { apply: 'Bewerben', applyBar: 'Auf diese Stelle bewerben' },
    filters: { active: 'Aktive Filter', remove: 'Filter {{label}} entfernen' },
  },
};

const en: Copy = {
  homeX: {
    hero: { jobs: 'See jobs', apply: 'Apply now' },
    trust: {
      eyebrow: 'Why people trust us',
      title: 'Numbers, stories and partners',
      subtitle: 'The words of our workers in Germany and the German companies we work with.',
      stories: 'Success stories',
      allStories: 'All stories',
      partners: 'Our partners',
      allPartners: 'All partners',
      months: 'Time to visa: {{count}} mo.',
    },
    job: { apply: 'Apply', applyBar: 'Apply for this job' },
    filters: { active: 'Active filters', remove: 'Remove filter {{label}}' },
  },
};

const ru: Copy = {
  homeX: {
    hero: { jobs: 'Смотреть вакансии', apply: 'Подать заявку' },
    trust: {
      eyebrow: 'Почему нам доверяют',
      title: 'Цифры, истории и партнёры',
      subtitle: 'Слова наших работников в Германии и немецкие компании, с которыми мы работаем.',
      stories: 'Истории успеха',
      allStories: 'Все истории',
      partners: 'Наши партнёры',
      allPartners: 'Все партнёры',
      months: 'До визы: {{count}} мес.',
    },
    job: { apply: 'Откликнуться', applyBar: 'Откликнуться на вакансию' },
    filters: { active: 'Выбранные фильтры', remove: 'Убрать фильтр {{label}}' },
  },
};

const tr: Copy = {
  homeX: {
    hero: { jobs: 'İlanlara bak', apply: 'Başvur' },
    trust: {
      eyebrow: 'Neden bize güveniyorlar',
      title: 'Rakamlar, hikâyeler ve ortaklar',
      subtitle: 'Almanya’daki çalışanlarımızın sözleri ve birlikte çalıştığımız Alman şirketleri.',
      stories: 'Başarı hikâyeleri',
      allStories: 'Tüm hikâyeler',
      partners: 'Ortaklarımız',
      allPartners: 'Tüm ortaklar',
      months: 'Vizeye kadar: {{count}} ay',
    },
    job: { apply: 'Başvur', applyBar: 'Bu ilana başvurun' },
    filters: { active: 'Seçili filtreler', remove: '{{label}} filtresini kaldır' },
  },
};

const uk: Copy = {
  homeX: {
    hero: { jobs: 'Дивитися вакансії', apply: 'Подати заявку' },
    trust: {
      eyebrow: 'Чому нам довіряють',
      title: 'Цифри, історії та партнери',
      subtitle: 'Слова наших працівників у Німеччині та німецькі компанії, з якими ми працюємо.',
      stories: 'Історії успіху',
      allStories: 'Усі історії',
      partners: 'Наші партнери',
      allPartners: 'Усі партнери',
      months: 'До візи: {{count}} міс.',
    },
    job: { apply: 'Відгукнутися', applyBar: 'Відгукнутися на вакансію' },
    filters: { active: 'Вибрані фільтри', remove: 'Прибрати фільтр {{label}}' },
  },
};

export const pagesHomeJobs = { az, de, en, ru, tr, uk };
