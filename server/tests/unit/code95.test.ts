import { describe, expect, it } from 'vitest';
import { appointmentPassed, code95Transition, daysUntil } from '../../src/lib/code95/flow.js';
import { isTruckCase, isTruckCategory, isTruckProfession, missingTruckRequirements, TRUCK_DRIVER_REQUIREMENTS, TRUCK_REQUIREMENT_FOLDER } from '../../src/lib/code95/truck.js';

const now = new Date('2026-12-07T10:00:00Z');
const later = new Date('2026-12-20T09:00:00Z');
const earlier = new Date('2026-12-01T09:00:00Z');

describe('Cod 95 status transitions', () => {
  it('the client asks only after the visa, on a truck driver case', () => {
    expect(code95Transition(null, 'REQUEST', { actor: 'CLIENT', caseStatus: 'APPROVED', truck: true, now })).toEqual({ ok: true, to: 'REQUESTED' });
    expect(code95Transition(null, 'REQUEST', { actor: 'CLIENT', caseStatus: 'DECISION_PENDING', truck: true, now })).toEqual({ ok: false, code: 'CODE95_NOT_AVAILABLE' });
    expect(code95Transition(null, 'REQUEST', { actor: 'CLIENT', caseStatus: 'APPROVED', truck: false, now })).toEqual({ ok: false, code: 'CODE95_NOT_AVAILABLE' });
    // Already asked: not twice; a cancelled one starts over.
    expect(code95Transition('REQUESTED', 'REQUEST', { actor: 'CLIENT', caseStatus: 'APPROVED', truck: true, now })).toMatchObject({ ok: false, code: 'CODE95_INVALID_TRANSITION' });
    expect(code95Transition('CANCELLED', 'REQUEST', { actor: 'CLIENT', caseStatus: 'APPROVED', truck: true, now })).toEqual({ ok: true, to: 'REQUESTED' });
  });

  it('visit → payment → appointment → completed', () => {
    expect(code95Transition('REQUESTED', 'BOOK_VISIT', { actor: 'CLIENT', now })).toEqual({ ok: true, to: 'PAYMENT_DUE' });
    expect(code95Transition('PAYMENT_DUE', 'BOOK_VISIT', { actor: 'CLIENT', now })).toEqual({ ok: true, to: 'PAYMENT_DUE' });
    expect(code95Transition('PAID', 'BOOK_VISIT', { actor: 'CLIENT', now })).toMatchObject({ ok: false });
    expect(code95Transition('PAYMENT_DUE', 'PAY', { actor: 'STAFF', now })).toEqual({ ok: true, to: 'PAID' });
    expect(code95Transition('REQUESTED', 'PAY', { actor: 'STAFF', now })).toEqual({ ok: true, to: 'PAID' });
    expect(code95Transition('PAID', 'PAY', { actor: 'STAFF', now })).toMatchObject({ ok: false, code: 'CODE95_INVALID_TRANSITION' });
    expect(code95Transition('REQUESTED', 'SCHEDULE', { actor: 'STAFF', now, at: later })).toMatchObject({ ok: false, code: 'CODE95_INVALID_TRANSITION' });
    expect(code95Transition('PAID', 'SCHEDULE', { actor: 'STAFF', now, at: later })).toEqual({ ok: true, to: 'SCHEDULED' });
    expect(code95Transition('SCHEDULED', 'SCHEDULE', { actor: 'STAFF', now, at: later })).toEqual({ ok: true, to: 'SCHEDULED' });
    expect(code95Transition('PAID', 'SCHEDULE', { actor: 'STAFF', now, at: earlier })).toEqual({ ok: false, code: 'APPOINTMENT_IN_PAST' });
    expect(code95Transition('SCHEDULED', 'UNSCHEDULE', { actor: 'STAFF', now })).toEqual({ ok: true, to: 'PAID' });
    expect(code95Transition('SCHEDULED', 'COMPLETE', { actor: 'STAFF', now, appointmentAt: later })).toEqual({ ok: false, code: 'APPOINTMENT_NOT_PASSED' });
    expect(code95Transition('SCHEDULED', 'COMPLETE', { actor: 'STAFF', now, appointmentAt: earlier })).toEqual({ ok: true, to: 'COMPLETED' });
    expect(code95Transition('PAID', 'COMPLETE', { actor: 'STAFF', now })).toMatchObject({ ok: false });
    expect(code95Transition('COMPLETED', 'CANCEL', { actor: 'STAFF', now })).toMatchObject({ ok: false });
  });

  it('staff-only steps and the client cancel before paying', () => {
    for (const action of ['PAY', 'SCHEDULE', 'UNSCHEDULE', 'COMPLETE'] as const) expect(code95Transition('PAID', action, { actor: 'CLIENT', now, at: later })).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(code95Transition('REQUESTED', 'BOOK_VISIT', { actor: 'STAFF', now })).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(code95Transition('PAYMENT_DUE', 'CANCEL', { actor: 'CLIENT', now })).toEqual({ ok: true, to: 'CANCELLED' });
    expect(code95Transition('PAID', 'CANCEL', { actor: 'CLIENT', now })).toEqual({ ok: false, code: 'CODE95_CANCEL_NOT_ALLOWED' });
    expect(code95Transition('SCHEDULED', 'CANCEL', { actor: 'STAFF', now })).toEqual({ ok: true, to: 'CANCELLED' });
    expect(code95Transition(null, 'PAY', { actor: 'STAFF', now })).toEqual({ ok: false, code: 'CODE95_NOT_FOUND' });
  });

  it('countdown and passed appointment', () => {
    expect(daysUntil(later, now)).toBe(13);
    expect(daysUntil(earlier, now)).toBe(0);
    expect(daysUntil(null, now)).toBeNull();
    expect(appointmentPassed({ status: 'SCHEDULED', appointmentAt: earlier }, now)).toBe(true);
    expect(appointmentPassed({ status: 'SCHEDULED', appointmentAt: later }, now)).toBe(false);
    expect(appointmentPassed({ status: 'PAID', appointmentAt: earlier }, now)).toBe(false);
  });
});

describe('truck driver cases', () => {
  it('category or profession', () => {
    expect(isTruckCategory('lkw-fahrer')).toBe(true);
    expect(isTruckCategory('pflege')).toBe(false);
    expect(isTruckProfession('LKW sürücüsü')).toBe(true);
    expect(isTruckProfession('Truck driver')).toBe(true);
    expect(isTruckProfession('Водитель грузовика')).toBe(true);
    expect(isTruckProfession('Kuryer (B kateqoriya)')).toBe(false);
    expect(isTruckCase({ categorySlug: null, profession: 'Aşpaz' })).toBe(false);
    expect(isTruckCase({ categorySlug: 'lkw-fahrer', profession: null })).toBe(true);
  });

  it('optional driver documents, each with its own drive folder, never added twice', () => {
    expect(TRUCK_DRIVER_REQUIREMENTS.every((r) => r.required === false && TRUCK_REQUIREMENT_FOLDER[r.key])).toBe(true);
    expect(Object.values(TRUCK_REQUIREMENT_FOLDER)).toEqual(['Fahrerkarte', 'Code 95', 'ADR']);
    const added = missingTruckRequirements(['PASSPORT', 'CODE95'], 7);
    expect(added.map((r) => [r.key, r.sortOrder, r.required])).toEqual([
      ['DRIVER_CARD', 7, false],
      ['ADR', 8, false],
    ]);
  });
});
