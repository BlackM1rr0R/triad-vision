import { describe, expect, it } from 'vitest';
import { PULSE_COOLDOWN_DAYS, milestoneFor, pulseAverage, pulseOpen, pulseSkipReason, type PulseDecisionInput } from '../../src/lib/stagePulse/logic.js';
import { digestBody, maskCandidateName, stageLines, digestWeek } from '../../src/lib/employerPipeline/digest.js';
import type { Pipeline } from '../../src/lib/employerPipeline/service.js';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-23T10:00:00Z');
const base = (over: Partial<PulseDecisionInput> = {}): PulseDecisionInput => ({
  milestone: 'CONTRACT_SIGNED',
  enabled: true,
  impersonating: false,
  isChildCase: false,
  clientActive: true,
  clientIsClient: true,
  alreadySentForMilestone: false,
  recentSentAt: [],
  now,
  ...over,
});

describe('stage pulse: who gets one', () => {
  it('maps only the three milestones', () => {
    expect(milestoneFor('CONTRACT_SIGNED')).toBe('CONTRACT_SIGNED');
    expect(milestoneFor('EMBASSY_REVIEW')).toBe('EMBASSY_REVIEW');
    expect(milestoneFor('APPOINTMENT_SCHEDULED')).toBe('APPOINTMENT_SCHEDULED');
    expect(milestoneFor('APPROVED')).toBeNull();
    expect(milestoneFor('DOCUMENTS_PENDING')).toBeNull();
  });
  it('sends by default and skips for every rule', () => {
    expect(pulseSkipReason(base())).toBeNull();
    expect(pulseSkipReason(base({ milestone: null }))).toBe('NOT_A_MILESTONE');
    expect(pulseSkipReason(base({ enabled: false }))).toBe('DISABLED');
    expect(pulseSkipReason(base({ impersonating: true }))).toBe('IMPERSONATING');
    expect(pulseSkipReason(base({ isChildCase: true }))).toBe('CHILD_CASE');
    expect(pulseSkipReason(base({ clientActive: false }))).toBe('CLIENT_INACTIVE');
    expect(pulseSkipReason(base({ alreadySentForMilestone: true }))).toBe('ALREADY_SENT');
  });
  it('7-day cooldown counts surveys and pulses', () => {
    expect(pulseSkipReason(base({ recentSentAt: [new Date(now.getTime() - 2 * DAY)] }))).toBe('COOLDOWN');
    expect(pulseSkipReason(base({ recentSentAt: [new Date(now.getTime() - (PULSE_COOLDOWN_DAYS + 1) * DAY)] }))).toBeNull();
  });
  it('open window and average', () => {
    expect(pulseOpen({ answeredAt: null, sentAt: new Date(now.getTime() - 3 * DAY) }, now)).toBe(true);
    expect(pulseOpen({ answeredAt: null, sentAt: new Date(now.getTime() - 20 * DAY) }, now)).toBe(false);
    expect(pulseOpen({ answeredAt: now, sentAt: now }, now)).toBe(false);
    expect(pulseAverage([5, 4, null, 4])).toBe(4.3);
    expect(pulseAverage([null])).toBeNull();
  });
});

describe('weekly employer e-mail: week key and name masking', () => {
  it('masks to first name + last initial', () => {
    expect(maskCandidateName('Orxan Həsənov')).toBe('Orxan H.');
    expect(maskCandidateName('  Anna  Maria müller ')).toBe('Anna M.');
    expect(maskCandidateName('Samir')).toBe('Samir');
    expect(maskCandidateName('')).toBe('—');
  });
  it('week key is the Baku Monday; window opens Monday 08:00 only', () => {
    expect(digestWeek(new Date('2026-12-21T04:30:00Z'))).toEqual({ monday: '2026-12-21', open: true }); // Mon 08:30 Baku
    expect(digestWeek(new Date('2026-12-21T03:30:00Z')).open).toBe(false); // Mon 07:30 Baku
    expect(digestWeek(new Date('2026-12-23T10:00:00Z'))).toEqual({ monday: '2026-12-21', open: false });
  });
  it('lists candidates per stage without full names', () => {
    const since = new Date('2026-12-10T10:00:00Z');
    const card = (name: string, stage: string) => ({ name, stage, stageSince: since, position: 'x', blockers: [], expectedArrival: null });
    const p = {
      summary: { total: 2, byStage: { CONTRACT: 1, RECOGNITION: 0, EMBASSY: 1, DECISION: 0, FLIGHT: 0, ARRIVED: 0, FIRST_DAY: 0 } },
      cards: [card('Orxan Həsənov', 'CONTRACT'), card('Samir Babayev', 'EMBASSY')],
    } as unknown as Pipeline;
    const text = stageLines(p, 'de');
    expect(text).toContain('Orxan H. – 10.12.2026');
    expect(text).toContain('Samir B.');
    expect(text).not.toContain('Həsənov');
    expect(digestBody(p, 'en', 'Boss', now)).not.toContain('Babayev - ');
  });
});
