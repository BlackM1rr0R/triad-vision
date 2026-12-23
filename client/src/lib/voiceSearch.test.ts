import { describe, expect, it } from 'vitest';
import { fold, parseTranscript, recognitionLang } from './voiceSearch';

const CITIES = ['Berlin', 'München', 'Hamburg', 'Frankfurt am Main', 'Köln'];

describe('recognitionLang', () => {
  it('maps the page language to a speech-recognition language', () => {
    expect(recognitionLang('az')).toBe('az-AZ');
    expect(recognitionLang('de')).toBe('de-DE');
    expect(recognitionLang('en')).toBe('en-US');
    expect(recognitionLang('ru')).toBe('ru-RU');
    expect(recognitionLang('tr')).toBe('tr-TR');
    expect(recognitionLang('uk')).toBe('uk-UA');
    expect(recognitionLang('en-GB')).toBe('en-US');
    expect(recognitionLang(undefined)).toBe('az-AZ');
  });
});

describe('fold', () => {
  it('lower-cases and removes diacritics', () => {
    expect(fold('MÜNCHEN')).toBe('munchen');
    expect(fold('Köln')).toBe('koln');
    expect(fold("Berlin-də")).toBe('berlin de');
  });
});

describe('parseTranscript', () => {
  it('sets the city and keeps the rest as the search text', () => {
    expect(parseTranscript('Berlin aşpaz', CITIES)).toEqual({ search: 'aşpaz', city: 'Berlin' });
    expect(parseTranscript('truck driver in Hamburg', CITIES)).toEqual({ search: 'truck driver in', city: 'Hamburg' });
  });
  it('is case and diacritics insensitive', () => {
    expect(parseTranscript('munchen elektrik', CITIES)).toEqual({ search: 'elektrik', city: 'München' });
    expect(parseTranscript('KÖLN sürücü', CITIES)).toEqual({ search: 'sürücü', city: 'Köln' });
  });
  it('strips Azerbaijani case endings, glued or after a hyphen', () => {
    expect(parseTranscript('Berlində aşpaz', CITIES)).toEqual({ search: 'aşpaz', city: 'Berlin' });
    expect(parseTranscript('Hamburqda'.replace('qda', 'gda'), CITIES)).toEqual({ search: '', city: 'Hamburg' });
    expect(parseTranscript('Münchendən iş', CITIES)).toEqual({ search: 'iş', city: 'München' });
    expect(parseTranscript('Berlin-də sürücü', CITIES)).toEqual({ search: 'sürücü', city: 'Berlin' });
    expect(parseTranscript("Hamburg'da kuryer", CITIES)).toEqual({ search: 'kuryer', city: 'Hamburg' });
  });
  it('matches multi-word cities', () => {
    expect(parseTranscript('Frankfurt am Main lager', CITIES)).toEqual({ search: 'lager', city: 'Frankfurt am Main' });
  });
  it('leaves the text alone when no city is named', () => {
    expect(parseTranscript('Pflegekraft', CITIES)).toEqual({ search: 'Pflegekraft', city: null });
    expect(parseTranscript('  ', CITIES)).toEqual({ search: '', city: null });
    expect(parseTranscript('Berlin', [])).toEqual({ search: 'Berlin', city: null });
  });
  it('does not match a city inside another word', () => {
    expect(parseTranscript('Berliner Brezel', CITIES).city).toBeNull();
  });
});
