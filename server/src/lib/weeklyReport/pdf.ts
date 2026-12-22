import { rgb } from 'pdf-lib';
import { A4, BAND, BRAND, Flow, LINE, MUTED, createDoc, fit, numberPages } from '../cv/pdfKit.js';
import { delta, KPI_KEYS, type KpiKey, type Kpis } from './kpis.js';
import { L, type L10n, type Lang } from '../reports/types.js';
import { CASE_STATUS } from '../reports/labels.js';
import { fmtMoney, type WeeklyExtras } from './extras.js';

/** Weekly management report as an A4 PDF: KPI boxes with week-over-week deltas and a two-bar comparison per KPI. */
const M = 50;
const RIGHT = A4[0] - M;
const GREY = rgb(0.72, 0.75, 0.8);
const GREEN = rgb(0.02, 0.47, 0.34);
const RED = rgb(0.72, 0.11, 0.11);

export const WEEKLY_TEXT = {
  title: L('Həftəlik hesabat', 'Wochenbericht', 'Weekly report', 'Недельный отчёт'),
  week: L('Səhifə', 'Seite', 'Page', 'Стр.'),
  vsPrev: L('əvvəlki həftə ilə müqayisə', 'im Vergleich zur Vorwoche', 'compared with the previous week', 'по сравнению с прошлой неделей'),
  thisWeek: L('Bu həftə', 'Diese Woche', 'This week', 'Эта неделя'),
  prevWeek: L('Əvvəlki həftə', 'Vorwoche', 'Previous week', 'Прошлая неделя'),
  note: L(
    'Rəqəmlər bazadakı hadisələrdən hesablanır (Berlin vaxtı, bazar ertəsi - bazar).',
    'Die Zahlen stammen aus den Ereignissen in der Datenbank (Europe/Berlin, Montag bis Sonntag).',
    'Figures come from events in the database (Europe/Berlin, Monday to Sunday).',
    'Цифры рассчитаны по событиям в базе (Europe/Berlin, с понедельника по воскресенье).',
  ),
  kpi: {
    registrations: L('Yeni qeydiyyatlar', 'Neue Registrierungen', 'New registrations', 'Новые регистрации'),
    cases: L('Yeni müraciətlər', 'Neue Anträge', 'New cases', 'Новые заявки'),
    documents: L('Yoxlanılan sənədlər', 'Geprüfte Dokumente', 'Documents reviewed', 'Проверено документов'),
    contracts: L('İmzalanan müqavilələr', 'Unterzeichnete Verträge', 'Contracts signed', 'Подписано договоров'),
    visas: L('Təsdiqlənən vizalar', 'Erteilte Visa', 'Visas approved', 'Одобрено виз'),
    revenueCents: L('Gəlir (ödənmiş qaimələr, EUR)', 'Umsatz (bezahlte Rechnungen, EUR)', 'Revenue (paid invoices, EUR)', 'Выручка (оплаченные счета, EUR)'),
  } as Record<KpiKey, L10n>,
  delayed: L('Gecikən müraciətlər', 'Verzögerte Anträge', 'Delayed cases', 'Задержанные заявки'),
  delayedRule: (d: number) =>
    L(
      `Açıq müraciət, ${d}+ gün eyni statusda (müraciətlər siyahısındakı "gecikmiş" filtri kimi). Hesabat yaradılan anın vəziyyəti.`,
      `Offener Antrag, ${d}+ Tage im selben Status (wie der Filter "überfällig" der Antragsliste). Stand zum Zeitpunkt des Berichts.`,
      `Open case, ${d}+ days in the same status (as the "overdue" filter of the cases list). State when the report was made.`,
      `Открытая заявка, ${d}+ дн. в одном статусе (как фильтр «просрочено» в списке заявок). Состояние на момент отчёта.`,
    ),
  delayedNone: L('Gecikən müraciət yoxdur.', 'Keine verzögerten Anträge.', 'No delayed cases.', 'Задержанных заявок нет.'),
  days: (n: number) => L(`${n} gün`, `${n} Tage`, `${n} days`, `${n} дн.`),
  unassigned: L('təyin edilməyib', 'nicht zugewiesen', 'unassigned', 'не назначен'),
  money: L('Pul', 'Geld', 'Money', 'Деньги'),
  visasWeek: L('Bu həftə təsdiqlənən vizalar', 'Diese Woche erteilte Visa', 'Visas approved this week', 'Одобрено виз за неделю'),
  paymentsWeek: L('Alınan ödənişlər (qeydə alınmış, ləğv edilməmiş)', 'Erhaltene Zahlungen (erfasst, nicht storniert)', 'Payments received (recorded, not voided)', 'Полученные платежи (учтённые, не аннулированные)'),
  logins: L('Admin girişləri', 'Admin-Anmeldungen', 'Admin sign-ins', 'Входы администраторов'),
  loginsNote: (d: number) =>
    L(
      `Əməkdaş, admin və super admin hesablarına uğurlu girişlər, son ${d} gün. IP ünvanları qısaldılıb; tam məlumat: Admin → Təhlükəsizlik xəbərdarlıqları. "!" = bu istifadəçi üçün yeni IP.`,
      `Erfolgreiche Anmeldungen von Mitarbeitenden, Admins und Super-Admins, letzte ${d} Tage. IP-Adressen gekürzt; volle Angaben: Admin → Sicherheitswarnungen. "!" = neue IP für diese Person.`,
      `Successful sign-ins of staff, admin and super-admin accounts, last ${d} days. IPs shortened; full detail: Admin → Security alerts. "!" = new IP for this user.`,
      `Успешные входы сотрудников, админов и супер-админов за последние ${d} дн. IP сокращены; подробности: Админ → Предупреждения безопасности. «!» = новый IP для пользователя.`,
    ),
  loginCols: { who: L('Kim', 'Wer', 'Who', 'Кто'), count: L('Giriş', 'Anm.', 'Sign-ins', 'Входы'), last: L('Sonuncu', 'Zuletzt', 'Last', 'Последний'), ips: L('IP / ölkə', 'IP / Land', 'IP / country', 'IP / страна'), method: L('Üsul', 'Methode', 'Method', 'Способ') },
  noLogins: L('Bu müddətdə giriş olmayıb.', 'Keine Anmeldungen in diesem Zeitraum.', 'No sign-ins in this period.', 'Входов за этот период не было.'),
  newIp: L('yeni IP', 'neue IP', 'new IP', 'новый IP'),
  failed: (n: number, ips: number) => L(`Uğursuz giriş cəhdləri: ${n} (${ips} fərqli IP)`, `Fehlgeschlagene Anmeldeversuche: ${n} (${ips} verschiedene IPs)`, `Failed sign-in attempts: ${n} (${ips} distinct IPs)`, `Неудачные попытки входа: ${n} (${ips} разных IP)`),
  alerts: L('Açıq təhlükəsizlik xəbərdarlıqları', 'Offene Sicherheitswarnungen', 'Open security alerts', 'Открытые предупреждения безопасности'),
  noAlerts: L('Açıq təhlükəsizlik xəbərdarlığı yoxdur.', 'Keine offenen Sicherheitswarnungen.', 'No open security alerts.', 'Открытых предупреждений безопасности нет.'),
  suspicious: L('ŞÜBHƏLİ', 'VERDÄCHTIG', 'SUSPICIOUS', 'ПОДОЗРИТЕЛЬНО'),
  severity: { LOW: L('aşağı', 'niedrig', 'low', 'низкий'), MEDIUM: L('orta', 'mittel', 'medium', 'средний'), HIGH: L('yüksək', 'hoch', 'high', 'высокий') } as Record<string, L10n>,
  hits: (n: number) => L(`${n} dəfə`, `${n}×`, `${n}×`, `${n} раз`),
  summary: L('Qısa xülasə', 'Kurzfassung', 'Summary', 'Кратко'),
  subject: L('Həftəlik hesabat', 'Wochenbericht', 'Weekly report', 'Недельный отчёт'),
  body: L(
    'Əlavədə keçən həftənin əsas göstəriciləri var (PDF).',
    'Im Anhang finden Sie die wichtigsten Kennzahlen der letzten Woche (PDF).',
    'Attached are last week key figures (PDF).',
    'Во вложении основные показатели прошлой недели (PDF).',
  ),
};

const fmt = (key: KpiKey, n: number) => (key === 'revenueCents' ? (n / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(n));

export const fmtDelta = (cur: number, prev: number) => {
  const d = delta(cur, prev);
  const sign = d.diff > 0 ? '+' : '';
  return `${sign}${d.diff}${d.percent !== null ? ` (${sign}${String(d.percent).replace('.', ',')} %)` : ''}`;
};

const when = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);

/**
 * Plain-text summary for the e-mail body (no full IPs; same numbers as the PDF). Pure — unit-tested.
 */
export const emailSummary = (current: Kpis, extras: WeeklyExtras, lang: Lang): string => {
  const T = WEEKLY_TEXT;
  const lines = [
    `${T.visasWeek[lang]}: ${current.visas}`,
    `${T.paymentsWeek[lang]}: ${extras.payments.count} · ${fmtMoney(extras.payments.byCurrency)}`,
    `${T.delayed[lang]} (${extras.delayed.days}+): ${extras.delayed.count}`,
    `${T.logins[lang]}: ${extras.logins.total} · ${extras.logins.rows.length} ${T.loginCols.who[lang].toLowerCase()}`,
    T.failed(extras.logins.failed, extras.logins.failedIps)[lang],
    `${T.alerts[lang]}: ${extras.alerts.length}`,
  ];
  const flagged = extras.logins.rows.filter((r) => r.suspicious);
  for (const r of flagged) lines.push(`! ${r.name}: ${T.newIp[lang]} ${r.newIps.join(', ')}${r.countries.length ? ` (${r.countries.join(', ')})` : ''}`);
  for (const a of extras.alerts.filter((x) => x.suspicious)) lines.push(`! ${T.suspicious[lang]}: ${a.title} (${T.severity[a.severity]?.[lang] ?? a.severity})${a.ip ? ` · ${a.ip}` : ''}`);
  return lines.join('\n');
};

const drawExtras = (flow: Flow, fonts: Awaited<ReturnType<typeof createDoc>>['fonts'], current: Kpis, x: WeeklyExtras, lang: Lang) => {
  const T = WEEKLY_TEXT;
  const head = (text: string) => {
    flow.need(60);
    flow.gap(14);
    flow.draw(text, M, { size: 12, bold: true, color: BRAND });
    flow.gap(8);
    flow.rule(M, RIGHT, LINE, 0.6);
    flow.gap(16);
  };
  const row = (cells: [string, number][], o: { bold?: boolean; color?: typeof RED } = {}) => {
    flow.need(14);
    cells.forEach(([text, at], i) => {
      const width = (cells[i + 1]?.[1] ?? RIGHT) - at - 6; // each cell ends where the next column starts
      flow.draw(fit(text, o.bold ? fonts.bold : fonts.regular, 8.5, width), at, { size: 8.5, bold: o.bold, color: o.color });
    });
    flow.gap(13);
  };

  head(T.money[lang]);
  flow.para(`${T.visasWeek[lang]}: ${current.visas}`, M, RIGHT - M, { size: 10 });
  flow.para(`${T.paymentsWeek[lang]}: ${x.payments.count} · ${fmtMoney(x.payments.byCurrency)}`, M, RIGHT - M, { size: 10 });

  head(`${T.delayed[lang]}: ${x.delayed.count}`);
  flow.para(T.delayedRule(x.delayed.days)[lang], M, RIGHT - M, { size: 8.5, color: MUTED });
  flow.gap(4);
  if (!x.delayed.items.length) flow.para(T.delayedNone[lang], M, RIGHT - M, { size: 9.5 });
  for (const c of x.delayed.items) row([[c.number, M], [CASE_STATUS[c.status]?.[lang] ?? c.status, M + 90], [c.staff ?? T.unassigned[lang], M + 260], [T.days(c.days)[lang], M + 420]]);

  head(T.logins[lang]);
  flow.para(T.loginsNote(x.logins.days)[lang], M, RIGHT - M, { size: 8.5, color: MUTED });
  flow.gap(4);
  const C = [M, M + 130, M + 170, M + 245, M + 400] as const;
  if (!x.logins.rows.length) flow.para(T.noLogins[lang], M, RIGHT - M, { size: 9.5 });
  else row([[T.loginCols.who[lang], C[0]], [T.loginCols.count[lang], C[1]], [T.loginCols.last[lang], C[2]], [T.loginCols.ips[lang], C[3]], [T.loginCols.method[lang], C[4]]], { bold: true });
  for (const r of x.logins.rows) {
    const ips = r.ips.map((ip) => (r.suspicious && r.newIps.includes(ip) ? `!${ip}` : ip)).join(', ');
    row(
      [
        [`${r.suspicious ? '! ' : ''}${r.name}`, C[0]],
        [String(r.count), C[1]],
        [when(r.lastAt), C[2]],
        [`${ips}${r.countries.length ? ` (${r.countries.join(', ')})` : ''}`, C[3]],
        [r.methods.join(', '), C[4]],
      ],
      { color: r.suspicious ? RED : undefined },
    );
  }
  flow.gap(4);
  flow.para(T.failed(x.logins.failed, x.logins.failedIps)[lang], M, RIGHT - M, { size: 9.5, bold: x.logins.failed > 0 });

  head(`${T.alerts[lang]}: ${x.alerts.length}`);
  if (!x.alerts.length) flow.para(T.noAlerts[lang], M, RIGHT - M, { size: 9.5 });
  for (const a of x.alerts) {
    const sev = T.severity[a.severity]?.[lang] ?? a.severity;
    flow.para(`${a.suspicious ? `[${T.suspicious[lang]}] ` : ''}${a.title} · ${sev} · ${T.hits(a.hits)[lang]} · ${when(a.lastSeenAt)}${a.ip ? ` · ${a.ip}` : ''}`, M, RIGHT - M, { size: 9, bold: a.suspicious, color: a.suspicious ? RED : undefined });
  }
};

export const buildWeeklyReportPdf = async (input: { weekKey: string; start: Date; end: Date; current: Kpis; previous: Kpis; lang: Lang; brandName: string; extras?: WeeklyExtras }) => {
  const T = WEEKLY_TEXT;
  const { lang } = input;
  const title = `${T.title[lang]} · ${input.weekKey}`;
  const { pdf, fonts } = await createDoc({ title, author: input.brandName, lang });
  const flow = new Flow(pdf, fonts, {
    top: A4[1] - 70,
    bottom: 60,
    onNewPage: (page) => page.drawRectangle({ x: 0, y: A4[1] - 10, width: A4[0], height: 10, color: BRAND }),
  });
  const day = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  flow.draw(input.brandName, M, { size: 13, bold: true, color: BRAND });
  flow.gap(40);
  flow.para(title, M, RIGHT - M, { size: 22, bold: true, leading: 28 });
  flow.gap(2);
  flow.draw(`${day(input.start)} - ${day(new Date(input.end.getTime() - 60 * 60 * 1000))}  ·  ${T.vsPrev[lang]}`, M, { size: 10, color: MUTED });
  flow.gap(28);

  const boxW = (RIGHT - M - 2 * 12) / 3;
  const boxH = 70;
  const top = flow.y + 8;
  KPI_KEYS.forEach((k, i) => {
    const row = Math.floor(i / 3);
    const x = M + (i % 3) * (boxW + 12);
    const y = top - row * (boxH + 12);
    const d = delta(input.current[k], input.previous[k]);
    flow.page.drawRectangle({ x, y: y - boxH, width: boxW, height: boxH, color: BAND });
    flow.page.drawText(fit(fmt(k, input.current[k]), fonts.bold, 22, boxW - 20), { x: x + 10, y: y - 30, size: 22, font: fonts.bold });
    flow.page.drawText(fit(T.kpi[k][lang], fonts.regular, 8, boxW - 20), { x: x + 10, y: y - 46, size: 8, font: fonts.regular, color: MUTED });
    flow.page.drawText(fit(fmtDelta(input.current[k], input.previous[k]), fonts.bold, 9, boxW - 20), { x: x + 10, y: y - 60, size: 9, font: fonts.bold, color: d.diff >= 0 ? GREEN : RED });
  });
  flow.y = top - 2 * (boxH + 12) - 14;

  flow.draw(`${T.thisWeek[lang]} / ${T.prevWeek[lang]}`, M, { size: 12, bold: true, color: BRAND });
  flow.gap(8);
  flow.rule(M, RIGHT, LINE, 0.6);
  flow.gap(18);
  const labelW = 190;
  const barW = RIGHT - M - labelW - 60;
  for (const k of KPI_KEYS) {
    const max = Math.max(1, input.current[k], input.previous[k]);
    flow.need(44);
    flow.draw(fit(T.kpi[k][lang], fonts.regular, 9, labelW - 8), M, { size: 9 });
    const bars: [number, typeof BRAND][] = [
      [input.current[k], BRAND],
      [input.previous[k], GREY],
    ];
    for (const [n, color] of bars) {
      const w = Math.max(2, (n / max) * barW);
      flow.page.drawRectangle({ x: M + labelW, y: flow.y - 2, width: w, height: 9, color });
      flow.draw(fmt(k, n), M + labelW + w + 5, { size: 8, bold: color === BRAND });
      flow.gap(12);
    }
    flow.gap(8);
  }
  flow.gap(6);
  flow.para(T.note[lang], M, RIGHT - M, { size: 8.5, color: MUTED });
  if (input.extras) drawExtras(flow, fonts, input.current, input.extras, lang);
  for (const p of flow.pages) p.drawText(fit(input.brandName, fonts.regular, 8, 360), { x: M, y: 24, size: 8, font: fonts.regular, color: MUTED });
  numberPages(flow.pages, fonts, T.week[lang], RIGHT, '/');
  return Buffer.from(await pdf.save());
};
