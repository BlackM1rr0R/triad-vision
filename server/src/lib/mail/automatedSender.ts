import type { Prisma } from '@prisma/client';

/**
 * Automated report / system senders (DMARC aggregate reports, TLS-RPT, bounces, postmaster digests). Their mail
 * never needs an answer, so it never counts as an "unanswered mail" work item.
 */
const LOCAL_PARTS = ['mailer-daemon', 'postmaster', 'dmarc', 'tls-rpt', 'tlsrpt', 'abuse', 'dmarc-reports', 'dmarc_reports'];
const REPORT_LOCAL = /(dmarc|tls-?rpt|smtp-tls|reporting|report-?service|bounces?)/i;
const REPORT_SUBJECT = /^(report domain:|dmarc (aggregate )?report|\[?dmarc|smtp tls report|tls-rpt|tls report|undelivered mail returned|mail delivery (status|failure)|delivery status notification)/i;

export const isAutomatedSender = (addr: string | null | undefined, subject?: string | null): boolean => {
  const a = (addr ?? '').trim().toLowerCase();
  const local = a.split('@')[0] ?? '';
  if (local && LOCAL_PARTS.includes(local)) return true;
  // noreply-dmarc-support@google.com, noreply-smtp-tls-reporting@google.com, dmarc-noreply@…
  if (/^(no-?reply|do-?not-?reply)/.test(local) && REPORT_LOCAL.test(local)) return true;
  if (/dmarc/.test(local) || /tls-?rpt/.test(local)) return true;
  return !!subject && REPORT_SUBJECT.test(subject.trim());
};

/**
 * Prisma filter that keeps these senders out of an "unanswered" query. NULL-safe: a message without a sender or a
 * subject stays in (NOT <col> LIKE would drop NULLs).
 */
export const notAutomatedSenderWhere: Prisma.MailMessageWhereInput[] = [
  {
    OR: [
      { fromAddr: null },
      {
        NOT: {
          OR: [
            ...LOCAL_PARTS.map((p) => ({ fromAddr: { startsWith: `${p}@` } })),
            { fromAddr: { contains: 'dmarc' } },
            { fromAddr: { contains: 'tls-rpt' } },
            { fromAddr: { contains: 'tls-reporting' } },
          ],
        },
      },
    ],
  },
  { OR: [{ subject: null }, { NOT: { subject: { startsWith: 'Report Domain:' } } }] },
];
