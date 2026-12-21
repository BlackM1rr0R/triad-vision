import { describe, expect, it } from 'vitest';
import { groupForClient, openActions } from './clientGroups';

// Wednesday, 16 December 2026
const now = new Date(2026, 11, 16, 12, 0);
const n = (id: string, type: string, day: number, hour = 9) => ({ id, type, createdAt: new Date(2026, 11, day, hour).toISOString() });
const ids = (g: ReturnType<typeof groupForClient<ReturnType<typeof n>>>) => Object.fromEntries(g.map((x) => [x.key, x.items.map((i) => i.id)]));

describe('client notification groups', () => {
  const items = [n('a', 'STATUS_CHANGED', 16), n('b', 'DOCUMENT_REJECTED', 15), n('c', 'NEW_MESSAGE', 14), n('d', 'DOCUMENT_REJECTED', 13), n('e', 'CONTRACT_SENT', 2)];

  it('today, this week (from Monday), older', () => {
    expect(ids(groupForClient(items, [], now))).toEqual({ today: ['a'], week: ['b', 'c'], older: ['d', 'e'] });
  });

  it('only notifications of an open action wait for an answer, as many as are open, newest first', () => {
    const g = groupForClient(items, [{ kind: 'FIX_DOCS', count: 1 }], now);
    expect(g[0].key).toBe('action');
    expect(ids(g)).toEqual({ action: ['b'], today: ['a'], week: ['c'], older: ['d', 'e'] });
    expect(ids(groupForClient(items, [{ kind: 'FIX_DOCS', count: 2 }], now)).action).toEqual(['b', 'd']);
    expect(ids(groupForClient(items, [{ kind: 'COMPLETE_PROFILE', count: 1 }], now)).action).toBeUndefined();
  });

  it('every item stays in exactly one group', () => {
    const g = groupForClient(items, [{ kind: 'SIGN_CONTRACT', count: 1 }, { kind: 'SIGN_DOCUMENTS', count: 1 }, { kind: 'ANSWER_MESSAGE', count: 3 }], now);
    expect(g.flatMap((x) => x.items.map((i) => i.id)).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('a cancelled invoice never waits for the client', () => {
    expect(ids(groupForClient([n('p', 'CLIENT_INVOICE_CANCELLED', 16), n('q', 'CLIENT_INVOICE_SENT', 15)], [{ kind: 'PAY_INVOICE', count: 1 }], now))).toEqual({ action: ['q'], today: ['p'] });
  });

  it('the actions of the next step, none while it is loading', () => {
    expect(openActions(undefined)).toEqual([]);
    expect(openActions({ primary: null, secondary: [] })).toEqual([]);
  });
});
