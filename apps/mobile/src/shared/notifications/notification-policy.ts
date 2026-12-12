export interface QuietHoursPreferences {
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

export function isWithinQuietHours(
  preferences: QuietHoursPreferences,
  date: Date,
): boolean {
  if (
    !preferences.quietHoursEnabled ||
    !preferences.quietHoursStart ||
    !preferences.quietHoursEnd
  ) {
    return false;
  }

  const toMinutes = (time: string): number => {
    const hours = Number(time.slice(0, 2));
    const minutes = Number(time.slice(3, 5));
    return hours * 60 + minutes;
  };
  const now = date.getHours() * 60 + date.getMinutes();
  const start = toMinutes(preferences.quietHoursStart);
  const end = toMinutes(preferences.quietHoursEnd);

  return start < end ? now >= start && now < end : now >= start || now < end;
}

export function notificationCategoryEnabled(
  category: 'favorites' | 'own_incidents' | 'general',
  preferences: {
    notifyFavorites: boolean;
    notifyOwnIncidents: boolean;
    notifyGeneralAlerts: boolean;
  },
): boolean {
  switch (category) {
    case 'favorites':
      return preferences.notifyFavorites;
    case 'own_incidents':
      return preferences.notifyOwnIncidents;
    case 'general':
      return preferences.notifyGeneralAlerts;
  }
}
