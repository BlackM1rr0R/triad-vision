import { describe, expect, it } from 'vitest';
import { detectForcedCategory, forcedCategoryHeaderValue } from '../../src/lib/ai/features/mailTriage.js';
import { siteMessageSubject } from '../../src/lib/siteMessage.js';

describe('X-Triad-Category header rule (website message form)', () => {
  it('maps the header to a category without any AI', () => {
    expect(detectForcedCategory(new Map([['x-triad-category', forcedCategoryHeaderValue('candidate')]]))).toBe('CANDIDATE');
    expect(detectForcedCategory(new Map([['x-triad-category', ` ${forcedCategoryHeaderValue('employer')} `]]))).toBe('EMPLOYER');
    expect(detectForcedCategory(new Map([['x-triad-category', { value: forcedCategoryHeaderValue('client') }]]))).toBe('EXISTING_CLIENT');
  });

  it('ignores an unsigned or wrongly signed header (an outside sender can set any header)', () => {
    expect(detectForcedCategory(new Map([['x-triad-category', 'candidate']]))).toBeNull();
    expect(detectForcedCategory(new Map([['x-triad-category', 'candidate.' + '0'.repeat(32)]]))).toBeNull();
    const employerSig = forcedCategoryHeaderValue('employer').split('.')[1];
    expect(detectForcedCategory(new Map([['x-triad-category', 'candidate.' + employerSig]]))).toBeNull();
  });

  it('ignores a missing, empty or unknown value', () => {
    expect(detectForcedCategory(undefined)).toBeNull();
    expect(detectForcedCategory(new Map())).toBeNull();
    expect(detectForcedCategory(new Map([['x-triad-category', 'urgent']]))).toBeNull();
    expect(detectForcedCategory(new Map([['x-triad-category', '']]))).toBeNull();
  });

  it('builds the subject "Saytdan mesaj — <name>" on one line', () => {
    expect(siteMessageSubject('Aysel')).toBe('Saytdan mesaj — Aysel');
    expect(siteMessageSubject('Aysel\r\nBcc: x@y.z')).toBe('Saytdan mesaj — Aysel Bcc: x@y.z');
  });
});
