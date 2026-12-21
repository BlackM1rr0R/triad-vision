import { describe, expect, it } from 'vitest';
import { docBehindStatus, homeGroups, segmentsOf, sortForList, STATE_OF, STATE_TONE } from './model';

describe('docProgress model', () => {
  it('turns counts into ordered segments with shares (empty parts left out)', () => {
    const s = segmentsOf({ total: 4, missing: 1, pending: 0, accepted: 2, rejected: 1, required: 4, requiredAccepted: 2 });
    expect(s).toEqual([
      { state: 'accepted', count: 2, share: 0.5 },
      { state: 'rejected', count: 1, share: 0.25 },
      { state: 'waiting', count: 1, share: 0.25 },
    ]);
    expect(segmentsOf({ total: 0, missing: 0, pending: 0, accepted: 0, rejected: 0, required: 0, requiredAccepted: 0 })).toEqual([]);
  });

  it('lists what needs the client first, required before optional', () => {
    const items = [
      { id: 'a', status: 'ACCEPTED' as const, required: true },
      { id: 'b', status: 'MISSING' as const, required: false },
      { id: 'c', status: 'MISSING' as const, required: true },
      { id: 'd', status: 'REJECTED' as const, required: true },
      { id: 'e', status: 'PENDING' as const, required: true },
    ];
    expect(sortForList(items).map((i) => i.id)).toEqual(['d', 'c', 'b', 'e', 'a']);
  });

  it('picks the file behind the status: accepted, else in review, else the newest rejected', () => {
    const d = (id: string, status: string, createdAt: string) => ({ id, status, createdAt });
    expect(docBehindStatus([d('a', 'REJECTED', '2026-01-03'), d('b', 'ACCEPTED', '2026-01-01')])?.id).toBe('b');
    expect(docBehindStatus([d('a', 'REJECTED', '2026-01-03'), d('b', 'PENDING', '2026-01-02')])?.id).toBe('b');
    expect(docBehindStatus([d('a', 'REJECTED', '2026-01-01'), d('b', 'REJECTED', '2026-01-02')])?.id).toBe('b');
    expect(docBehindStatus([])).toBeUndefined();
  });

  it('uses the same state words and tones as the case page chips', () => {
    expect(STATE_OF).toEqual({ MISSING: 'waiting', PENDING: 'review', ACCEPTED: 'accepted', REJECTED: 'rejected' });
    expect(STATE_TONE).toEqual({ waiting: 'neutral', review: 'warning', accepted: 'success', rejected: 'danger' });
  });

  it('home card: only what the client can upload now needs them, nothing is dropped', () => {
    const items = [
      { id: 1, status: 'REJECTED' as const, uploadable: true },
      { id: 2, status: 'MISSING' as const, uploadable: true },
      { id: 3, status: 'MISSING' as const, uploadable: false },
      { id: 4, status: 'PENDING' as const, uploadable: false },
      { id: 5, status: 'ACCEPTED' as const, uploadable: false },
    ];
    const g = homeGroups(items);
    expect(g.todo.map((i) => i.id)).toEqual([1, 2]);
    expect([g.review, g.accepted, g.later].map((x) => x.map((i) => i.id))).toEqual([[4], [5], [3]]);
  });
});
