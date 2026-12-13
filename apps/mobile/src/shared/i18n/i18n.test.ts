import {
  TRANSLATIONS,
  formatClockTime,
  formatDistanceWithPreferences,
  formatDurationWithPreferences,
  translate,
} from './index';

describe('i18n catalog completeness and formatters (HU-065)', () => {
  it('defines identical non-empty keys in es and en without broken placeholders', () => {
    const esKeys = Object.keys(TRANSLATIONS.es).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(enKeys).toEqual(esKeys);

    for (const key of esKeys) {
      const esValue = TRANSLATIONS.es[key as keyof typeof TRANSLATIONS.es];
      const enValue = TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en];
      expect(esValue.trim().length).toBeGreaterThan(0);
      expect(enValue.trim().length).toBeGreaterThan(0);
      expect(translate('es', key as keyof typeof TRANSLATIONS.es)).toBe(esValue);
      expect(translate('en', key as keyof typeof TRANSLATIONS.en)).toBe(enValue);
    }
  });

  it('explains the required quiet hours format in both languages', () => {
    expect(translate('es', 'quietHoursInvalid')).toMatch(/distintas.*HH:MM/);
    expect(translate('en', 'quietHoursInvalid')).toMatch(/different.*HH:MM/);
  });

  it('formats metric and imperial distances cleanly', () => {
    expect(formatDistanceWithPreferences(350, 'metric', 'es')).toBe('350 m');
    expect(formatDistanceWithPreferences(1460, 'metric', 'es')).toBe('1,5 km');
    expect(formatDistanceWithPreferences(1460, 'metric', 'en')).toBe('1.5 km');
    expect(formatDistanceWithPreferences(100, 'imperial', 'en')).toBe('328 ft');
    expect(formatDistanceWithPreferences(1609.344, 'imperial', 'en')).toBe('1.0 mi');
    expect(formatDurationWithPreferences(75, 'en')).toBe('1 h 15 min');
  });

  it('formats 24h and 12h clock times accurately', () => {
    expect(formatClockTime('00:05', '12h')).toBe('12:05 AM');
    expect(formatClockTime('12:30', '12h')).toBe('12:30 PM');
    expect(formatClockTime('14:45', '12h')).toBe('2:45 PM');
    expect(formatClockTime('14:45', '24h')).toBe('14:45');
  });
});

it('translates state titles, next actions and the basemap restriction', () => {
  for (const key of [
    'state_network',
    'state_empty',
    'state_expired',
    'state_undated',
    'action_network',
    'stateRetry',
    'confirmDiscard',
    'localMode',
  ] as const) {
    expect(translate('es', key)).not.toBe(translate('en', key));
  }
});
