import { describe, expect, it } from 'vitest';
import { agentTasks, companyTasks, partnerTasks, splitTabs } from './tasks';

describe('"do this now" of the employer cabinet', () => {
  it('orders decisions first and leaves out what is unknown or not allowed', () => {
    expect(companyTasks({ quotes: 1, candidates: 3, sign: 0, vacancies: 2 }).map((t) => [t.key, t.count])).toEqual([['company.candidates', 3], ['company.quotes', 1]]);
    expect(companyTasks({})).toEqual([]);
  });

  it('asks for the first vacancy only when there is none', () => {
    expect(companyTasks({ vacancies: 0 })).toEqual([{ key: 'company.first', count: 1, to: '/company/vacancies/new' }]);
    expect(companyTasks({ vacancies: 1 })).toEqual([]);
  });
});

describe('"do this now" of the partner cabinet', () => {
  const cases = [{ id: 'a', nextAction: 'UPLOAD_DOCUMENTS' }, { id: 'b', nextAction: 'WAIT_REVIEW' }, { id: 'c', nextAction: 'SUBMIT_DOCUMENTS' }, { id: 'd' }];

  it('uploads and submissions only with the right; a single case opens directly', () => {
    expect(partnerTasks({ cases })).toEqual([]);
    expect(partnerTasks({ cases, canUpload: true })).toEqual([{ key: 'partner.upload', count: 1, to: '/partner/clients/a' }]);
    expect(partnerTasks({ cases: [...cases, { id: 'e', nextAction: 'UPLOAD_DOCUMENTS' }], canUpload: true, canSubmit: true }).map((t) => t.to)).toEqual(['/partner/clients', '/partner/clients/c']);
  });

  it('names the client who must sign, or counts them; visits to confirm come first', () => {
    const one = [{ id: 'z', name: 'Zaur Zaurov' }];
    expect(partnerTasks({ sign: one })).toEqual([{ key: 'partner.sign', count: 1, to: '/partner/clients/z', name: 'Zaur Zaurov' }]);
    expect(partnerTasks({ sign: [...one, { id: 'y', name: 'Yusif' }] })).toEqual([{ key: 'partner.sign', count: 2, to: '/partner/clients' }]);
    expect(partnerTasks({ sign: one, visits: [{ id: 'v', name: 'Vüsal' }] }).map((t) => t.key)).toEqual(['partner.visit', 'partner.sign']);
    expect(partnerTasks({ sign: [], visits: [] })).toEqual([]);
  });

  it('first client only for partners who may add clients', () => {
    expect(partnerTasks({ clients: 0, canAdd: true }).map((t) => t.key)).toEqual(['partner.first']);
    expect(partnerTasks({ clients: 0 })).toEqual([]);
  });
});

describe('splitTabs', () => {
  const tabs = ['/x', '/x/a', '/x/b', '/x/c', '/x/d', '/x/e'].map((to) => ({ to }));

  it('keeps a short menu whole', () => {
    expect(splitTabs(tabs.slice(0, 5), [], 4)).toEqual({ main: tabs.slice(0, 5), rest: [] });
  });

  it('picks by importance and keeps the menu order', () => {
    const r = splitTabs(tabs, ['/x', '/x/d', '/x/a', '/x/e'], 4);
    expect(r.main.map((t) => t.to)).toEqual(['/x', '/x/a', '/x/d', '/x/e']);
    expect(r.rest.map((t) => t.to)).toEqual(['/x/b', '/x/c']);
  });
});

describe('"do this now" of the agent cabinet', () => {
  it('asks for the IBAN only once there is an amount, and for the first client only when there is none', () => {
    expect(agentTasks({ active: true, hasIban: false, earnings: 100, referrals: 3 }).map((t) => t.key)).toEqual(['agent.iban']);
    expect(agentTasks({ active: true, hasIban: true, earnings: 100, referrals: 3 })).toEqual([]);
    expect(agentTasks({ active: true, hasIban: false, earnings: 0, referrals: 0 }).map((t) => t.key)).toEqual(['agent.first']);
    expect(agentTasks({ active: false, hasIban: false, earnings: 100, referrals: 0 })).toEqual([]);
  });
});
