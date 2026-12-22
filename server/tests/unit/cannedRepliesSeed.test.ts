import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  prisma: {
    setting: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    mailTemplate: { count: vi.fn(), create: vi.fn() },
    user: { findFirst: vi.fn() },
  },
}));
vi.mock('../../src/db.js', () => ({ prisma: m.prisma }));

const { seedTeamCannedReplies, STARTER_REPLIES } = await import('../../src/lib/cannedRepliesSeed.js');
const { normalizeShortcut } = await import('../../src/lib/cannedReplies.js');

describe('starter canned replies', () => {
  it('eight replies, each in az / de / en / ru, with valid shortcuts', () => {
    expect(STARTER_REPLIES).toHaveLength(8);
    for (const r of STARTER_REPLIES) {
      expect(normalizeShortcut(r.shortcut)).toBe(r.shortcut);
      for (const l of ['az', 'de', 'en', 'ru'] as const) {
        expect(r.texts[l].name.length).toBeGreaterThan(0);
        expect(r.texts[l].name.length).toBeLessThanOrEqual(80);
        expect(r.texts[l].text.length).toBeGreaterThan(0);
      }
    }
  });
  it('never offers apostille / translation or booking embassy appointments', () => {
    const all = STARTER_REPLIES.flatMap((r) => Object.values(r.texts).map((x) => x.text)).join('\n');
    expect(all).not.toMatch(/apostil|tərcümə|Übersetz|translat|перевод|апостил/iu);
    expect(all).not.toMatch(/we (have )?booked|wir haben .* gebucht|sizin üçün görüş al/iu);
  });
});

describe('seedTeamCannedReplies', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.prisma.mailTemplate.create.mockImplementation(async () => ({ id: `t${m.prisma.mailTemplate.create.mock.calls.length}` }));
    m.prisma.setting.create.mockResolvedValue({});
    m.prisma.setting.update.mockResolvedValue({});
  });

  it('seeds 32 shared rows once, owned by the first super admin, and records their ids', async () => {
    m.prisma.setting.findUnique.mockResolvedValue(null);
    m.prisma.mailTemplate.count.mockResolvedValue(0);
    m.prisma.user.findFirst.mockResolvedValueOnce({ id: 'root' });
    expect(await seedTeamCannedReplies()).toBe(32);
    const first = m.prisma.mailTemplate.create.mock.calls[0][0].data;
    expect(first).toMatchObject({ userId: 'root', shared: true, shortcut: 'sened', lang: 'az' });
    const saved = m.prisma.setting.update.mock.calls[0][0].data.value as { ids: string[] };
    expect(saved.ids).toHaveLength(32);
  });

  it('is a no-op once the flag exists', async () => {
    m.prisma.setting.findUnique.mockResolvedValue({ key: 'cannedRepliesSeeded', value: {} });
    expect(await seedTeamCannedReplies()).toBe(0);
    expect(m.prisma.mailTemplate.create).not.toHaveBeenCalled();
  });

  it('does not seed when the team already has replies (and sets the flag)', async () => {
    m.prisma.setting.findUnique.mockResolvedValue(null);
    m.prisma.mailTemplate.count.mockResolvedValue(3);
    expect(await seedTeamCannedReplies()).toBe(0);
    expect(m.prisma.mailTemplate.create).not.toHaveBeenCalled();
    expect(m.prisma.setting.create).toHaveBeenCalledTimes(1);
  });

  it('waits (no flag) while there is no admin to own the rows', async () => {
    m.prisma.setting.findUnique.mockResolvedValue(null);
    m.prisma.mailTemplate.count.mockResolvedValue(0);
    m.prisma.user.findFirst.mockResolvedValue(null);
    expect(await seedTeamCannedReplies()).toBe(0);
    expect(m.prisma.setting.create).not.toHaveBeenCalled();
  });
});
