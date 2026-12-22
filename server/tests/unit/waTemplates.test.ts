import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  setting: null as unknown,
  prisma: {
    setting: { findUnique: vi.fn(), upsert: vi.fn() },
    reminderLog: { create: vi.fn() },
  },
  sendWhatsApp: vi.fn(),
  sendWhatsAppTemplate: vi.fn(),
  sendSms: vi.fn(),
  preferredChannel: vi.fn(),
}));
vi.mock('../../src/db.js', () => ({ prisma: m.prisma }));
vi.mock('../../src/lib/messaging/outbound.js', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/messaging/outbound.js')>()),
  sendWhatsApp: m.sendWhatsApp,
  sendWhatsAppTemplate: m.sendWhatsAppTemplate,
  sendSms: m.sendSms,
  preferredChannel: m.preferredChannel,
}));

const wt = await import('../../src/lib/messaging/waTemplates.js');
const { templateBody, parseTemplateBody } = await import('../../src/lib/messaging/outbound.js');
const { remindOne } = await import('../../src/lib/messaging/appointmentReminders.js');

const settings = (over: Partial<Record<(typeof wt.WA_TEMPLATE_KINDS)[number], { name: string; lang: string }>> = {}) =>
  wt.normaliseWaTemplates(over);

describe('normaliseWaTemplates', () => {
  it('fills every kind with empty values by default', () => {
    const s = wt.normaliseWaTemplates(null);
    for (const k of wt.WA_TEMPLATE_KINDS) expect(s[k]).toEqual({ name: '', lang: '' });
  });
  it('drops invalid names and languages', () => {
    const s = wt.normaliseWaTemplates({ MISSING_DOCS: { name: 'Bad Name!', lang: 'xx-yy' }, BOOKING: { name: ' consultation_reminder ', lang: 'en_US' } });
    expect(s.MISSING_DOCS).toEqual({ name: '', lang: '' });
    expect(s.BOOKING).toEqual({ name: 'consultation_reminder', lang: 'en_US' });
  });
});

describe('templateFor', () => {
  it('is null without a name (today’s behaviour)', () => {
    expect(wt.templateFor(settings(), 'MISSING_DOCS', 'az')).toBeNull();
  });
  it('uses the client’s language when no fixed language is set', () => {
    const s = settings({ MISSING_DOCS: { name: 'missing_documents_reminder', lang: '' } });
    expect(wt.templateFor(s, 'MISSING_DOCS', 'ru')).toEqual({ name: 'missing_documents_reminder', lang: 'ru' });
    expect(wt.templateFor(s, 'MISSING_DOCS', 'de')).toEqual({ name: 'missing_documents_reminder', lang: 'de' });
    expect(wt.templateFor(s, 'MISSING_DOCS', null)).toEqual({ name: 'missing_documents_reminder', lang: 'az' });
  });
  it('a fixed language wins over the client’s', () => {
    const s = settings({ INTERVIEW: { name: 'job_interview_reminder', lang: 'en_US' } });
    expect(wt.templateFor(s, 'INTERVIEW', 'az')).toEqual({ name: 'job_interview_reminder', lang: 'en_US' });
    expect(wt.templateFor(s, 'BOOKING', 'az')).toBeNull();
  });
});

describe('templateParams', () => {
  it('missing documents: first name, count, list', () => {
    expect(wt.templateParams('MISSING_DOCS', { firstName: 'Əli', count: 2, documents: ['Pasport', 'Diplom'] })).toEqual(['Əli', '2', 'Pasport, Diplom']);
  });
  it('appointments: first name and date/time', () => {
    expect(wt.templateParams('APPOINTMENT_EMBASSY', { firstName: 'Ali', dateTime: '20 Nov, 09:30' })).toEqual(['Ali', '20 Nov, 09:30']);
  });
  it('cleans values Meta would refuse (new lines, tabs, long runs of spaces, empty)', () => {
    expect(wt.templateParams('BOOKING', { firstName: '', dateTime: 'a\n\tb     c' })).toEqual(['—', 'a b c']);
  });
  it('every suggested body uses exactly the variables of its kind', () => {
    for (const k of wt.WA_TEMPLATE_KINDS) {
      for (const body of Object.values(wt.SUGGESTED_TEMPLATES[k].body)) {
        const vars = new Set(Array.from(body.matchAll(/\{\{(\d+)\}\}/g), (x) => Number(x[1])));
        expect([...vars].sort()).toEqual(wt.WA_TEMPLATE_VARS[k].map((_, i) => i + 1));
        expect(body).not.toMatch(/^\{\{|\}\}$/); // Meta: no variable at the start or end
      }
      expect(wt.SUGGESTED_TEMPLATES[k].name).toMatch(wt.TEMPLATE_NAME);
    }
  });
});

describe('template log body', () => {
  it('round-trips name, language and parameters', () => {
    const body = templateBody('Hello\n\nText', { name: 'x_y', lang: 'az', params: ['Əli', '2'] });
    expect(body.startsWith('Hello\n\nText')).toBe(true);
    expect(parseTemplateBody(body)).toEqual({ name: 'x_y', lang: 'az', params: ['Əli', '2'] });
  });
  it('free text is not a template', () => {
    expect(parseTemplateBody('Just text')).toBeNull();
    expect(parseTemplateBody('Text\n\n[wa-template] {broken')).toBeNull();
  });
});

describe('remindOne template selection', () => {
  const now = new Date('2026-12-01T08:00:00Z');
  const due = {
    kind: 'BOOKING' as const,
    id: 'b1',
    at: new Date(now.getTime() + 60 * 60_000),
    user: { id: 'u1', firstName: 'Ali', phone: '+994501234567', whatsappOptIn: true, smsNotifications: true, isActive: true, locale: 'en' as const },
  };
  beforeEach(() => {
    vi.clearAllMocks();
    m.prisma.reminderLog.create.mockResolvedValue({});
    m.sendWhatsApp.mockResolvedValue({ id: 'row' });
    m.sendWhatsAppTemplate.mockResolvedValue({ id: 'row' });
    m.sendSms.mockResolvedValue({ id: 'row' });
  });

  it('WhatsApp without a configured template sends the free text (unchanged)', async () => {
    m.preferredChannel.mockReturnValue('WHATSAPP');
    m.prisma.setting.findUnique.mockResolvedValue(null);
    expect(await remindOne(due, [120, 1440], now)).toBe(true);
    expect(m.sendWhatsApp).toHaveBeenCalledTimes(1);
    expect(m.sendWhatsAppTemplate).not.toHaveBeenCalled();
  });

  it('WhatsApp with a configured template sends it with first name and date', async () => {
    m.preferredChannel.mockReturnValue('WHATSAPP');
    m.prisma.setting.findUnique.mockResolvedValue({ key: 'whatsappTemplates', value: { BOOKING: { name: 'consultation_reminder', lang: '' } } });
    expect(await remindOne(due, [120, 1440], now)).toBe(true);
    expect(m.sendWhatsApp).not.toHaveBeenCalled();
    const [, tpl] = m.sendWhatsAppTemplate.mock.calls[0];
    expect(tpl.name).toBe('consultation_reminder');
    expect(tpl.lang).toBe('en');
    expect(tpl.params[0]).toBe('Ali');
    expect(tpl.params).toHaveLength(2);
  });

  it('SMS ignores templates', async () => {
    m.preferredChannel.mockReturnValue('SMS');
    m.prisma.setting.findUnique.mockResolvedValue({ key: 'whatsappTemplates', value: { BOOKING: { name: 'consultation_reminder', lang: '' } } });
    expect(await remindOne(due, [120, 1440], now)).toBe(true);
    expect(m.sendSms).toHaveBeenCalledTimes(1);
    expect(m.sendWhatsAppTemplate).not.toHaveBeenCalled();
  });

  it('an already claimed reminder sends nothing (throttle kept)', async () => {
    m.preferredChannel.mockReturnValue('WHATSAPP');
    m.prisma.reminderLog.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
    expect(await remindOne(due, [120, 1440], now)).toBe(false);
    expect(m.sendWhatsApp).not.toHaveBeenCalled();
    expect(m.sendWhatsAppTemplate).not.toHaveBeenCalled();
  });
});
