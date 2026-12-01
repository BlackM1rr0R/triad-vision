import { describe, expect, it } from 'vitest';
import { REMINDER_COOLDOWN_MS, withinCooldown } from '../../src/lib/verificationReminders.js';

describe('withinCooldown', () => {
  const now = new Date('2026-01-10T12:00:00Z');
  it('is false without a previous e-mail', () => {
    expect(withinCooldown(null, now)).toBe(false);
    expect(withinCooldown(undefined, now)).toBe(false);
  });
  it('is true under 24 h and false from 24 h on', () => {
    expect(withinCooldown(new Date(now.getTime() - REMINDER_COOLDOWN_MS + 1000), now)).toBe(true);
    expect(withinCooldown(new Date(now.getTime() - REMINDER_COOLDOWN_MS), now)).toBe(false);
  });
});
