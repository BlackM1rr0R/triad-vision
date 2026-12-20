import { describe, expect, it } from 'vitest';
import { berlinInstant, canProposeInterview, firmCandidateName, firmDecisionError, normaliseSlots, pickError, safeMeetingUrl, showsVisaProgress, visibleToFirm } from '../../src/lib/partnerFirms/rules.js';

const now = new Date('2027-01-04T08:00:00.000Z');

describe('partner firms: decisions', () => {
  it('open candidates take any decision; final ones only change through staff', () => {
    expect(firmDecisionError('NEW', 'SHORTLISTED', null)).toBeNull();
    expect(firmDecisionError('SHORTLISTED', 'ACCEPTED', null)).toBeNull();
    expect(firmDecisionError('NEW', 'REJECTED', ' ')).toBe('REASON_REQUIRED');
    expect(firmDecisionError('NEW', 'REJECTED', 'Kein Führerschein')).toBeNull();
    expect(firmDecisionError('ACCEPTED', 'REJECTED', 'x y z')).toBe('DECISION_FINAL');
    expect(firmDecisionError('SHORTLISTED', 'SHORTLISTED', null)).toBe('DECISION_UNCHANGED');
    expect(firmDecisionError('WITHDRAWN', 'ACCEPTED', null)).toBe('CANDIDATE_NOT_FOUND');
  });
  it('visibility, interviews and the visa timeline follow the status', () => {
    expect(visibleToFirm('WITHDRAWN')).toBe(false);
    expect(visibleToFirm('REJECTED')).toBe(true);
    expect(canProposeInterview('REJECTED')).toBe(false);
    expect(canProposeInterview('ACCEPTED')).toBe(true);
    expect(showsVisaProgress('SHORTLISTED')).toBe(false);
    expect(showsVisaProgress('ACCEPTED')).toBe(true);
  });
  it('shows first name + initial until accepted', () => {
    expect(firmCandidateName({ firstName: 'Aysel', lastName: 'məmmədova' }, 'SHORTLISTED')).toBe('Aysel M.');
    expect(firmCandidateName({ firstName: 'Aysel', lastName: 'Məmmədova' }, 'ACCEPTED')).toBe('Aysel Məmmədova');
  });
});

describe('partner firms: interview slots (Europe/Berlin)', () => {
  it('reads German wall time across the clock change', () => {
    expect(berlinInstant('2027-01-12', '10:30')?.toISOString()).toBe('2027-01-12T09:30:00.000Z'); // CET
    expect(berlinInstant('2027-07-12', '10:30')?.toISOString()).toBe('2027-07-12T08:30:00.000Z'); // CEST
    expect(berlinInstant('2027-02-30', '10:30')).toBeNull();
    expect(berlinInstant('2027-01-12', '24:00')).toBeNull();
  });
  it('validates count, notice, horizon and overlaps', () => {
    const r = normaliseSlots([{ day: '2027-01-12', time: '14:00' }, { day: '2027-01-12', time: '10:00' }], 45, now);
    expect(r.ok && r.slots.map((d) => d.toISOString())).toEqual(['2027-01-12T09:00:00.000Z', '2027-01-12T13:00:00.000Z']);
    expect(normaliseSlots([], 45, now)).toEqual({ ok: false, code: 'SLOTS_COUNT' });
    expect(normaliseSlots(Array.from({ length: 6 }, (_, i) => ({ day: '2027-01-2' + i, time: '10:00' })), 45, now)).toEqual({ ok: false, code: 'SLOTS_COUNT' });
    expect(normaliseSlots([{ day: '2027-01-04', time: '10:00' }], 45, now)).toEqual({ ok: false, code: 'SLOT_TOO_SOON' });
    expect(normaliseSlots([{ day: '2027-09-01', time: '10:00' }], 45, now)).toEqual({ ok: false, code: 'SLOT_TOO_FAR' });
    expect(normaliseSlots([{ day: '2027-01-12', time: '10:00' }, { day: '2027-01-12', time: '10:30' }], 45, now)).toEqual({ ok: false, code: 'SLOTS_OVERLAP' });
  });
  it('the candidate may pick only an offered, future slot of an open proposal', () => {
    const i = { status: 'OPEN', slots: ['2027-01-12T09:00:00.000Z', '2027-01-12T13:00:00.000Z'] };
    expect(pickError(i, '2027-01-12T13:00:00.000Z', now)).toMatchObject({ ok: true });
    expect(pickError(i, '2027-01-12T12:00:00.000Z', now)).toEqual({ ok: false, code: 'SLOT_NOT_OFFERED' });
    expect(pickError({ ...i, status: 'BOOKED' }, '2027-01-12T13:00:00.000Z', now)).toEqual({ ok: false, code: 'INTERVIEW_NOT_OPEN' });
    expect(pickError(i, '2027-01-12T09:00:00.000Z', new Date('2027-01-13T00:00:00.000Z'))).toEqual({ ok: false, code: 'SLOT_PASSED' });
  });
  it('accepts https meeting links only', () => {
    expect(safeMeetingUrl('https://meet.example.com/a')).toBe('https://meet.example.com/a');
    expect(safeMeetingUrl('javascript:alert(1)')).toBeNull();
    expect(safeMeetingUrl('http://x.example')).toBeNull();
  });
});
