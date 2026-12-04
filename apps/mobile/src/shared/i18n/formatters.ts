import type { DistanceUnit, SupportedLanguage, TimeFormat } from '@unimovil/contracts';

const METERS_PER_FOOT = 0.3048;
const METERS_PER_MILE = 1609.344;

/** Formats a distance in meters according to the user's selected unit and locale. */
export function formatDistanceWithPreferences(
  distanceMeters: number,
  distanceUnit: DistanceUnit = 'metric',
  language: SupportedLanguage = 'es',
): string {
  const safeMeters = Math.max(0, distanceMeters);
  if (distanceUnit === 'imperial') {
    const feet = safeMeters / METERS_PER_FOOT;
    if (feet < 528) {
      return `${Math.round(feet)} ft`;
    }
    const miles = safeMeters / METERS_PER_MILE;
    const formatted =
      language === 'es' ? miles.toFixed(1).replace('.', ',') : miles.toFixed(1);
    return `${formatted} mi`;
  }

  if (safeMeters < 1000) {
    return `${Math.round(safeMeters)} m`;
  }
  const kilometers = (safeMeters / 1000).toFixed(1);
  return `${language === 'es' ? kilometers.replace('.', ',') : kilometers} km`;
}

/** Formats duration minutes cleanly across languages. */
export function formatDurationWithPreferences(
  durationMinutes: number,
  _language: SupportedLanguage = 'es',
): string {
  if (durationMinutes < 60) return `${durationMinutes} min`;
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** Formats a HH:MM clock time string in 24h or 12h representation. */
export function formatClockTime(hhmm: string, timeFormat: TimeFormat = '24h'): string {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour = Number(match[1]);
  const minute = match[2]!;
  if (timeFormat === '24h') {
    return `${String(hour).padStart(2, '0')}:${minute}`;
  }
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minute} ${period}`;
}
