import { z } from 'zod';

export const notificationCategories = [
  'favorites',
  'own_incidents',
  'general_alerts',
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];

export const notificationPlatforms = ['android', 'ios', 'web'] as const;
export type NotificationPlatform = (typeof notificationPlatforms)[number];

export const deviceNotificationPermissions = [
  'granted',
  'denied',
  'blocked',
  'undetermined',
  'unsupported',
] as const;
export type DeviceNotificationPermission =
  (typeof deviceNotificationPermissions)[number];

export const notificationTargetTypes = [
  'notice',
  'incident',
  'place',
  'transit-stop',
  'transit-line',
] as const;
export type NotificationTargetType = (typeof notificationTargetTypes)[number];

export const notificationDeliveryStatuses = [
  'in_app_only_provider_pending',
  'in_app_only_no_device',
  'suppressed_quiet_hours',
] as const;
export type NotificationDeliveryStatus = (typeof notificationDeliveryStatuses)[number];

export const pushChannelStatuses = ['push_provider_unavailable'] as const;
export type PushChannelStatus = (typeof pushChannelStatuses)[number];

export const MAX_NOTIFICATION_DEVICES_PER_USER = 10;
export const MAX_NOTIFICATION_EVENTS_PER_USER = 50;
export const NOTIFICATION_DEVICE_TTL_DAYS = 90;

function isSafeInstallationId(value: string): boolean {
  if (value.length < 8 || value.length > 120) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const isDigit = code >= 48 && code <= 57;
    const isUpper = code >= 65 && code <= 90;
    const isLower = code >= 97 && code <= 122;
    const isAllowedSymbol =
      code === 45 || // -
      code === 46 || // .
      code === 58 || // :
      code === 95; // _
    if (!isDigit && !isUpper && !isLower && !isAllowedSymbol) {
      return false;
    }
  }
  return true;
}

export const upsertNotificationDeviceSchema = z
  .object({
    installationId: z.string().trim().refine(isSafeInstallationId, {
      message:
        'El identificador de instalación debe tener entre 8 y 120 caracteres seguros.',
    }),
    platform: z.enum(notificationPlatforms),
    permissionStatus: z.enum(deviceNotificationPermissions),
    subscriptionToken: z.string().trim().min(16).max(1024).nullable().optional(),
    label: z.string().trim().min(1).max(80).nullable().optional(),
  })
  .strict();

export type UpsertNotificationDeviceInput = z.infer<
  typeof upsertNotificationDeviceSchema
>;

export interface RegisteredNotificationDevice {
  id: string;
  installationId: string;
  platform: NotificationPlatform;
  permissionStatus: DeviceNotificationPermission;
  hasToken: boolean;
  tokenHint: string | null;
  label: string | null;
  active: boolean;
  expiresAt: string;
  revokedAt: string | null;
  lastSeenAt: string;
  updatedAt: string;
}

export interface UserNotificationEvent {
  id: string;
  eventKey: string;
  category: NotificationCategory;
  reasonLabel: string;
  title: string;
  body: string;
  targetType: NotificationTargetType;
  targetId: string;
  deepLinkPath: string;
  deliveryStatus: NotificationDeliveryStatus;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsInboxResponse {
  pushChannelStatus: PushChannelStatus;
  unreadCount: number;
  items: readonly UserNotificationEvent[];
}

function parseClockMinutes(clock: string | null | undefined): number | null {
  if (!clock || clock.length !== 5 || clock[2] !== ':') return null;
  const hours = Number(clock.slice(0, 2));
  const minutes = Number(clock.slice(3, 5));
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function currentMinutesInTimeZone(referenceNow: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(referenceNow);
  const hours = Number(parts.find((item) => item.type === 'hour')?.value ?? '0');
  const minutes = Number(parts.find((item) => item.type === 'minute')?.value ?? '0');
  return hours * 60 + minutes;
}

/**
 * Evaluates whether a timestamp falls within the user's configured quiet hours,
 * supporting both daytime windows (09:00..17:00) and overnight windows (22:00..08:00).
 */
export function isWithinQuietHours(
  referenceNow: Date,
  quietHoursEnabled: boolean,
  quietHoursStart: string | null | undefined,
  quietHoursEnd: string | null | undefined,
  timeZone = 'Europe/Madrid',
): boolean {
  if (!quietHoursEnabled) return false;
  const startMinutes = parseClockMinutes(quietHoursStart);
  const endMinutes = parseClockMinutes(quietHoursEnd);
  if (startMinutes === null || endMinutes === null || startMinutes === endMinutes) {
    return false;
  }
  const nowMinutes = currentMinutesInTimeZone(referenceNow, timeZone);
  if (startMinutes < endMinutes) {
    return nowMinutes >= startMinutes && nowMinutes < endMinutes;
  }
  return nowMinutes >= startMinutes || nowMinutes < endMinutes;
}

/** Resolves the authorized in-app destination route for a notification target (HU-064.2). */
export function resolveNotificationDeepLink(
  targetType: NotificationTargetType,
  targetId: string,
): string {
  const cleanId = targetId.trim();
  switch (targetType) {
    case 'notice':
      return `/notices?noticeId=${encodeURIComponent(cleanId)}`;
    case 'incident':
      return `/incidents?incidentId=${encodeURIComponent(cleanId)}`;
    case 'transit-stop': {
      const placeId = cleanId.startsWith('emt-stop-') ? cleanId : `emt-stop-${cleanId}`;
      return `/?v=1&share=place&placeId=${encodeURIComponent(placeId)}`;
    }
    case 'transit-line':
    case 'place':
    default:
      return `/?v=1&share=place&placeId=${encodeURIComponent(cleanId)}`;
  }
}
