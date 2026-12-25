import { describe, expect, it } from 'vitest';
import { isAutomatedSender, notAutomatedSenderWhere } from '../../src/lib/mail/automatedSender.js';
import { inquiryOrigin } from '../../src/lib/inquiryOrigin.js';
import { classifySteps, tabOfCode, waitingOfCode } from '../../src/lib/caseNext/waiting.js';
import { NOTIFY_CODES, STAFF_ACTION_LABEL, staffActionLabel } from '../../src/lib/caseNext/needsStaffTexts.js';
import { cachedVariant, outputLanguageInstruction, resolveAnalysisLanguage } from '../../src/lib/ai/features/mailTriageLang.js';

describe('automated mail senders', () => {
  it('DMARC / TLS-RPT reports, bounces and postmaster never count as unanswered', () => {
    expect(isAutomatedSender('noreply-dmarc-support@google.com')).toBe(true);
    expect(isAutomatedSender('noreply-smtp-tls-reporting@google.com')).toBe(true);
    expect(isAutomatedSender('mailer-daemon@triad-vision.de')).toBe(true);
    expect(isAutomatedSender('postmaster@example.org')).toBe(true);
    expect(isAutomatedSender('dmarc@yahoo.com')).toBe(true);
    expect(isAutomatedSender('someone@x.de', 'Report Domain: triad-vision.de Submitter: google.com Report-ID: 1')).toBe(true);
  });
  it('real people (also a no-reply that is not a report) stay', () => {
    expect(isAutomatedSender('ali@gmail.com', 'Viza haqqında')).toBe(false);
    expect(isAutomatedSender('tania@example.com')).toBe(false);
    expect(isAutomatedSender(null, null)).toBe(false);
    expect(isAutomatedSender('noreply@shop.de', 'Your order')).toBe(false);
  });
  it('the query filter keeps NULL senders in (NOT LIKE would drop them)', () => {
    expect(notAutomatedSenderWhere[0]).toMatchObject({ OR: [{ fromAddr: null }, { NOT: expect.anything() }] });
    expect(notAutomatedSenderWhere[1]).toMatchObject({ OR: [{ subject: null }, expect.anything()] });
  });
});

describe('inquiry origin', () => {
  it('names where a lead came from', () => {
    expect(inquiryOrigin({})).toBe('site');
    expect(inquiryOrigin({ source: 'event:abc' })).toBe('event');
    expect(inquiryOrigin({ source: 'external-job:7' })).toBe('externalJob');
    expect(inquiryOrigin({ agentId: 'a1' })).toBe('agent');
    expect(inquiryOrigin({ partnerId: 'p1' })).toBe('partner');
    expect(inquiryOrigin({ landingPageId: 'l1' })).toBe('landing');
  });
});

describe('who acts next on a case', () => {
  const step = (code: never, tone: 'urgent' | 'action' | 'info' = 'action') => ({ code, tone, params: {} });
  it('classifies the rules', () => {
    expect(waitingOfCode('DOCS_TO_REVIEW')).toBe('staff');
    expect(waitingOfCode('TRIAD_SIGN_CONTRACT')).toBe('staff');
    expect(waitingOfCode('AWAIT_CLIENT')).toBe('client');
    expect(waitingOfCode('AWAIT_PAYMENT')).toBe('client');
    expect(waitingOfCode('AWAIT_DECISION')).toBe('none');
    expect(waitingOfCode('VISA_REFUSED')).toBe('none');
  });
  it('any staff step wins, even below a client step; else the top step decides', () => {
    expect(classifySteps([step('AWAIT_CLIENT' as never, 'info'), step('DOCS_TO_REVIEW' as never)])).toMatchObject({ waiting: 'staff', staffCode: 'DOCS_TO_REVIEW' });
    expect(classifySteps([step('AWAIT_CLIENT' as never, 'info')])).toMatchObject({ waiting: 'client', staffCode: null });
    expect(classifySteps([step('AWAIT_DECISION' as never, 'info')])).toMatchObject({ waiting: 'none' });
    expect(classifySteps([])).toMatchObject({ waiting: 'none', staffCode: null });
  });
  it('links to the tab where the step is done', () => {
    expect(tabOfCode('DOCS_TO_REVIEW')).toBe('documents');
    expect(tabOfCode('UNANSWERED_MESSAGE')).toBe('communication');
    expect(tabOfCode('VISA_APPROVED')).toBe('postArrival');
    expect(tabOfCode('AWAIT_DECISION')).toBe('overview');
  });
  it('every staff step has a label in four languages; notification codes are staff steps', () => {
    // VISA_APPROVED is decided in the database (arrival / Cod 95 still open), not by the rule code alone.
    expect(waitingOfCode('VISA_APPROVED')).toBe('none');
    for (const code of Object.keys(STAFF_ACTION_LABEL).filter((c) => c !== 'VISA_APPROVED')) expect(waitingOfCode(code as never)).toBe('staff');
    for (const code of NOTIFY_CODES) {
      for (const l of ['az', 'de', 'en', 'ru'] as const) expect(staffActionLabel(code, l).length).toBeGreaterThan(3);
      if (code !== 'VISA_APPROVED') expect(waitingOfCode(code)).toBe('staff');
    }
  });
});

describe('mail analysis language', () => {
  it('defaults to the staff member UI language, explicit choice wins, az when unknown', () => {
    expect(resolveAnalysisLanguage(undefined, 'de')).toBe('de');
    expect(resolveAnalysisLanguage('ru', 'de')).toBe('ru');
    expect(resolveAnalysisLanguage('xx', 'en')).toBe('en');
    expect(resolveAnalysisLanguage(null, 'fr')).toBe('az');
    expect(resolveAnalysisLanguage(undefined, undefined)).toBe('az');
    expect(resolveAnalysisLanguage('tr', 'az')).toBe('tr');
  });
  it('the prompt names the language and keeps the reply draft in the mail language', () => {
    const p = outputLanguageInstruction('az');
    expect(p).toContain('Azerbaijani');
    expect(p).toContain('replyDraft');
  });
  it('a language analysed before comes from the cache (no new AI call)', () => {
    const summary = { byLang: { de: { text: 'Hallo', intent: 'x' } } };
    expect(cachedVariant(summary, 'de')?.text).toBe('Hallo');
    expect(cachedVariant(summary, 'ru')).toBeNull();
    expect(cachedVariant(null, 'az')).toBeNull();
  });
});
