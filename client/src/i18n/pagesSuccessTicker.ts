// Live success ticker on the home page (anonymised: kind, profession, city, time). Registered by components/home/SuccessTicker.tsx.

const az = { successTicker: { label: 'Son uğurlar', VISA_APPROVED: 'Viza təsdiqləndi', ARRIVED: 'Almaniyaya çatdı', inCity: '{{city}} şəhərində', profession: 'İxtisas: {{profession}}' } };
const de = { successTicker: { label: 'Aktuelle Erfolge', VISA_APPROVED: 'Visum genehmigt', ARRIVED: 'In Deutschland angekommen', inCity: 'in {{city}}', profession: 'Beruf: {{profession}}' } };
const en = { successTicker: { label: 'Latest successes', VISA_APPROVED: 'Visa approved', ARRIVED: 'Arrived in Germany', inCity: 'in {{city}}', profession: 'Profession: {{profession}}' } };
const ru = { successTicker: { label: 'Свежие успехи', VISA_APPROVED: 'Виза одобрена', ARRIVED: 'Приехал(а) в Германию', inCity: 'в городе {{city}}', profession: 'Профессия: {{profession}}' } };
const tr = { successTicker: { label: 'Son başarılar', VISA_APPROVED: 'Vize onaylandı', ARRIVED: 'Almanya’ya ulaştı', inCity: '{{city}} şehrinde', profession: 'Meslek: {{profession}}' } };
const uk = { successTicker: { label: 'Свіжі успіхи', VISA_APPROVED: 'Візу схвалено', ARRIVED: 'Прибув(ла) до Німеччини', inCity: 'у місті {{city}}', profession: 'Професія: {{profession}}' } };

export const pagesSuccessTicker = { az, de, en, ru, tr, uk };
