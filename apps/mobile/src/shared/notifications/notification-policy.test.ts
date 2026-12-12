import { isWithinQuietHours, notificationCategoryEnabled } from './notification-policy';

describe('notification policy (HU-063, HU-064)', () => {
  it('handles quiet hours that cross midnight using device-local time', () => {
    const preferences = {
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
    };

    expect(isWithinQuietHours(preferences, new Date(2026, 11, 12, 23, 30))).toBe(true);
    expect(isWithinQuietHours(preferences, new Date(2026, 11, 13, 7, 59))).toBe(true);
    expect(isWithinQuietHours(preferences, new Date(2026, 11, 13, 8, 0))).toBe(false);
    expect(isWithinQuietHours(preferences, new Date(2026, 11, 13, 12, 0))).toBe(false);
  });

  it('does not apply saved quiet hours while they are disabled', () => {
    expect(
      isWithinQuietHours(
        {
          quietHoursEnabled: false,
          quietHoursStart: '22:00',
          quietHoursEnd: '08:00',
        },
        new Date(2026, 11, 12, 23, 30),
      ),
    ).toBe(false);
  });

  it('maps each persisted category to its independent preference', () => {
    const preferences = {
      notifyFavorites: false,
      notifyOwnIncidents: true,
      notifyGeneralAlerts: false,
    };

    expect(notificationCategoryEnabled('favorites', preferences)).toBe(false);
    expect(notificationCategoryEnabled('own_incidents', preferences)).toBe(true);
    expect(notificationCategoryEnabled('general', preferences)).toBe(false);
  });
});
