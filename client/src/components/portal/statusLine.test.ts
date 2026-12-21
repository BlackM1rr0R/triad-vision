import { describe, expect, it } from 'vitest';
import { sameAsCard } from './StatusLine';

describe('status line on the cabinet home', () => {
  it('repeats the card only when the stage asks for the same action', () => {
    expect(sameAsCard({ stage: 'FIX_DOCS', required: true }, { kind: 'FIX_DOCS' })).toBe(true);
    expect(sameAsCard({ stage: 'EMBASSY_FIX', required: true }, { kind: 'FIX_DOCS' })).toBe(true);
    expect(sameAsCard({ stage: 'PAY', required: true }, { kind: 'PAY_CASE' })).toBe(true);
  });

  it('stays visible when it says something else', () => {
    expect(sameAsCard({ stage: 'FIX_DOCS', required: true }, { kind: 'PAY_INVOICE' })).toBe(false);
    expect(sameAsCard({ stage: 'FIX_DOCS', required: true }, null)).toBe(false);
    expect(sameAsCard({ stage: 'DOCS_REVIEW', required: false }, { kind: 'FILL_FORM' })).toBe(false);
    expect(sameAsCard({ stage: 'EMBASSY_UPLOAD', required: true, note: 'MAIN_SENT' }, { kind: 'UPLOAD_DOCS' })).toBe(false);
    expect(sameAsCard({ stage: 'SOMETHING_NEW', required: true }, { kind: 'FIX_DOCS' })).toBe(false);
  });
});
