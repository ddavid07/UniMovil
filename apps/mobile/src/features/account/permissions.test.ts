import { Linking } from 'react-native';
import { createDevicePermissionsGateway } from './permissions';
import type { LocationGateway } from '../campus/domain/location';

describe('createDevicePermissionsGateway (HU-007, HU-063.4)', () => {
  it('tracks location and web notifications independently and detects revocation', async () => {
    let granted = true;
    const locationGateway: LocationGateway = {
      getForegroundPermission: async () => ({ granted, canAskAgain: true }),
      requestForegroundPermission: async () => ({ granted, canAskAgain: true }),
      areLocationServicesEnabled: async () => true,
      getCurrentPosition: async () => null,
      openSettings: jest.fn(async () => undefined),
    };

    const originalNotification = globalThis.Notification;
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      value: {
        permission: 'default',
        requestPermission: jest.fn(async () => 'granted'),
      },
    });

    try {
      const gateway = createDevicePermissionsGateway(locationGateway, 'web');
      const initial = await gateway.readStatus();
      expect(initial).toEqual({
        location: 'granted',
        locationServicesEnabled: true,
        notifications: 'undetermined',
      });

      granted = false;
      const afterRevocation = await gateway.readStatus();
      expect(afterRevocation.location).toBe('blocked');

      const requestedNotification = await gateway.requestNotificationPermission();
      expect(requestedNotification).toBe('granted');
    } finally {
      Object.defineProperty(globalThis, 'Notification', {
        configurable: true,
        value: originalNotification,
      });
    }
  });

  it('reads and requests native notification permission independently and opens settings', async () => {
    const locationGateway: LocationGateway = {
      getForegroundPermission: async () => ({ granted: false, canAskAgain: false }),
      requestForegroundPermission: async () => ({ granted: false, canAskAgain: false }),
      areLocationServicesEnabled: async () => false,
      getCurrentPosition: async () => null,
      openSettings: jest.fn(async () => undefined),
    };
    const settingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);

    try {
      const notificationAdapter = {
        readStatus: jest.fn(async () => 'undetermined' as const),
        requestPermission: jest.fn(async () => 'granted' as const),
      };
      const gateway = createDevicePermissionsGateway(
        locationGateway,
        'android',
        notificationAdapter,
      );
      const snapshot = await gateway.readStatus();
      expect(snapshot).toEqual({
        location: 'blocked',
        locationServicesEnabled: false,
        notifications: 'undetermined',
      });
      expect(await gateway.requestNotificationPermission()).toBe('granted');
      expect(notificationAdapter.requestPermission).toHaveBeenCalledTimes(1);
      await gateway.openSettings();
      expect(settingsSpy).toHaveBeenCalledTimes(1);
    } finally {
      settingsSpy.mockRestore();
    }
  });
});
