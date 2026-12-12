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

      const notifications: DevicePermissionStatus =
        platformOs === 'web' ? readWebNotificationPermission() : 'unsupported';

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
      if (platformOs !== 'web' || typeof globalThis.Notification === 'undefined') {
        return 'unsupported';
      }
      try {
        const result = await globalThis.Notification.requestPermission();
        if (result === 'granted') return 'granted';
        if (result === 'denied') return 'blocked';
        return 'undetermined';
      } catch {
        return 'unsupported';
      }
    },

    async openSettings(): Promise<void> {
      await Linking.openSettings();
    },
  };
}

export const devicePermissionsGateway = createDevicePermissionsGateway();
