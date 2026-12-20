import { describe, expect, it } from 'vitest';
import { GUIDE_STEPS, cityKey, guideProgress, resolveCityGuide, stepItemId } from './lifeGuide';

describe('life guide city resolution', () => {
  it('normalises German city names and aliases', () => {
    expect(cityKey('München')).toBe('muenchen');
    expect(cityKey('Munich')).toBe('muenchen');
    expect(cityKey('Frankfurt am Main')).toBe('frankfurt');
    expect(cityKey('Kempten (Allgäu)')).toBe('kempten');
    expect(cityKey('Köln')).toBe('koeln');
    expect(cityKey('  ')).toBeNull();
    expect(cityKey(null)).toBeNull();
  });

  it('gives the city portal for the Anmeldung and the transport operator in a known city', () => {
    const g = resolveCityGuide('Berlin');
    expect(g.known).toBe(true);
    const anmeldung = g.steps.find((s) => s.key === 'anmeldung')!;
    expect(anmeldung.officialUrl).toContain('service.berlin.de');
    expect(anmeldung.mapUrl).toContain(encodeURIComponent('Bürgeramt Berlin'));
    expect(g.steps.find((s) => s.key === 'ticket')!.transport).toBe('BVG');
  });

  it('falls back to map searches in an unknown city and to nationwide links without a city', () => {
    const g = resolveCityGuide('Gütersloh');
    expect(g.known).toBe(false);
    expect(g.city).toBe('Gütersloh');
    expect(g.steps.find((s) => s.key === 'anmeldung')!.officialUrl).toBeNull();
    expect(g.steps.find((s) => s.key === 'anmeldung')!.mapUrl).toContain(encodeURIComponent('Bürgeramt Gütersloh'));
    const none = resolveCityGuide(null);
    expect(none.city).toBeNull();
    expect(none.steps.find((s) => s.key === 'rundfunk')!.officialUrl).toBe('https://www.rundfunkbeitrag.de');
    expect(none.steps.find((s) => s.key === 'sim')!.mapUrl).toContain('Mobilfunk');
  });

  it('counts progress and names the next step in month order', () => {
    expect(guideProgress(new Set()).next).toBe(GUIDE_STEPS[0].key);
    const p = guideProgress(new Set([stepItemId('sim'), stepItemId('anmeldung'), 'step:unknown']));
    expect(p.done).toBe(2);
    expect(p.total).toBe(GUIDE_STEPS.length);
    expect(p.next).toBe('ticket');
  });
});
