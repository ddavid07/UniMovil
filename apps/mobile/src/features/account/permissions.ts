import { Linking, Platform } from 'react-native';
import type { LocationGateway } from '../campus/domain/location';

export type DevicePermissionStatus =
  'granted' | 'denied' | 'blocked' | 'undetermined' | 'unsupported';

export interface DevicePermissionsSnapshot {
  location: DevicePermissionStatus;
  locationServicesEnabled: boolean;
  notifications: DevicePermissionStatus;
}

export interface DevicePermissionsGateway {
  readStatus(): Promise<DevicePermissionsSnapshot>;
  requestLocationPermission(): Promise<DevicePermissionStatus>;
  requestNotificationPermission(): Promise<DevicePermissionStatus>;
  openSettings(): Promise<void>;
}

export interface NotificationPermissionAdapter {
  readStatus(): Promise<DevicePermissionStatus>;
  requestPermission(): Promise<DevicePermissionStatus>;
}

function mapLocationPermission(
  permission: { granted: boolean; canAskAgain: boolean },
  previous: DevicePermissionStatus | null,
): DevicePermissionStatus {
  if (permission.granted) return 'granted';
  if (!permission.canAskAgain) return 'blocked';
  return previous === 'granted' ? 'blocked' : 'undetermined';
}

function readWebNotificationPermission(): DevicePermissionStatus {
  if (typeof globalThis.Notification === 'undefined') {
    return 'unsupported';
  }
  switch (globalThis.Notification.permission) {
    case 'granted':
      return 'granted';
    case 'denied':
      return 'blocked';
    case 'default':
    default:
      return 'undetermined';
  }
}

async function resolveDefaultLocationGateway(): Promise<LocationGateway> {
  const { expoLocationGateway } = await import('../campus/data/expo-location-gateway');
  return expoLocationGateway;
}

export function createDevicePermissionsGateway(
  locationGateway?: LocationGateway,
  platformOs: string = Platform.OS,
  notificationAdapter?: NotificationPermissionAdapter,
): DevicePermissionsGateway {
  let previousLocationStatus: DevicePermissionStatus | null = null;

  return {
    async readStatus(): Promise<DevicePermissionsSnapshot> {
      let location: DevicePermissionStatus;
      let locationServicesEnabled = true;

      try {
        const gateway = locationGateway ?? (await resolveDefaultLocationGateway());
        locationServicesEnabled = await gateway.areLocationServicesEnabled();
        const permission = await gateway.getForegroundPermission();
        location = mapLocationPermission(permission, previousLocationStatus);
        previousLocationStatus = location;
      } catch {
        location = 'unsupported';
      }

      let notifications: DevicePermissionStatus;
      if (platformOs === 'web') {
        notifications = readWebNotificationPermission();
      } else {
        try {
          notifications = await (
            notificationAdapter ?? (await resolveNativeNotificationAdapter())
          ).readStatus();
        } catch {
          notifications = 'unsupported';
        }
      }

      return {
        location,
        locationServicesEnabled,
        notifications,
      };
    },

    async requestLocationPermission(): Promise<DevicePermissionStatus> {
      try {
        const gateway = locationGateway ?? (await resolveDefaultLocationGateway());
        const permission = await gateway.requestForegroundPermission();
        const status = permission.granted
          ? 'granted'
          : permission.canAskAgain
            ? 'denied'
            : 'blocked';
        previousLocationStatus = status;
        return status;
      } catch {
        return 'unsupported';
      }
    },

    async requestNotificationPermission(): Promise<DevicePermissionStatus> {
      try {
        if (platformOs === 'web') {
          if (typeof globalThis.Notification === 'undefined') return 'unsupported';
          const result = await globalThis.Notification.requestPermission();
          if (result === 'granted') return 'granted';
          if (result === 'denied') return 'blocked';
          return 'undetermined';
        }
        return await (
          notificationAdapter ?? (await resolveNativeNotificationAdapter())
        ).requestPermission();
      } catch {
        return 'unsupported';
      }
    },

    async openSettings(): Promise<void> {
      await Linking.openSettings();
    },
  };
}

async function resolveNativeNotificationAdapter(): Promise<NotificationPermissionAdapter> {
  const notifications = await import('./native-notification-permissions');
  return {
    readStatus: notifications.readNativeNotificationPermission,
    requestPermission: notifications.requestNativeNotificationPermission,
  };
}

export const devicePermissionsGateway = createDevicePermissionsGateway();
