import { AppState } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { NotificationsInboxPanel } from './NotificationsInboxPanel';
import { devicePermissionsGateway } from './permissions';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

const mockRequest = jest.fn();
const mockUser = { id: 'user-1', email: 'student@ucm.es' };

jest.mock('./AuthProvider', () => ({
  useAuth: () => ({
    user: mockUser,
    request: mockRequest,
  }),
}));

describe('NotificationsInboxPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders deduplicated events with quiet-hours state, opens related targets, and propagates revoked OS permissions', async () => {
    const appStateListeners: Array<(state: string) => void> = [];
    const appStateSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener) => {
        appStateListeners.push(listener as (state: string) => void);
        return { remove: jest.fn() };
      });

    let currentNotificationPermission: 'granted' | 'blocked' = 'granted';
    const readStatusSpy = jest
      .spyOn(devicePermissionsGateway, 'readStatus')
      .mockImplementation(async () => ({
        location: 'undetermined',
        locationServicesEnabled: true,
        notifications: currentNotificationPermission,
      }));

    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/me/notifications') {
        return {
          json: async () => ({
            pushChannelStatus: 'push_provider_unavailable',
            unreadCount: 1,
            items: [
              {
                id: 'evt-1',
                eventKey: 'notice:1:rev:2',
                category: 'favorites',
                reasonLabel: 'Aviso en tus favoritos · Facultad de Informática',
                title: 'Acceso norte en obras',
                body: 'Facultad de Informática: Paso cerrado temporalmente.',
                targetType: 'notice',
                targetId: 'notice-fdi-1',
                deepLinkPath: '/notices?noticeId=notice-fdi-1',
                deliveryStatus: 'suppressed_quiet_hours',
                readAt: null,
                createdAt: '2026-12-05T23:10:00.000Z',
              },
            ],
          }),
        };
      }
      if (path === '/me/devices' && (!init || !init.method || init.method === 'GET')) {
        return {
          json: async () => ({
            devices: [
              {
                id: 'dev-1',
                installationId: 'inst-existing',
                platform: 'web',
                permissionStatus: 'granted',
                hasToken: true,
                tokenHint: '•••4321',
                label: 'Navegador web',
                active: true,
                expiresAt: '2027-03-05T10:00:00.000Z',
                revokedAt: null,
                lastSeenAt: '2026-12-05T10:00:00.000Z',
                updatedAt: '2026-12-05T10:00:00.000Z',
              },
            ],
          }),
        };
      }
      if (path === '/me/devices' && init?.method === 'PUT') {
        const parsedBody = JSON.parse(String(init.body)) as {
          installationId: string;
          permissionStatus: string;
        };
        return {
          json: async () => ({
            device: {
              id: 'dev-synced',
              installationId: parsedBody.installationId,
              platform: 'web',
              permissionStatus: parsedBody.permissionStatus,
              hasToken: false,
              tokenHint: null,
              label: 'Navegador web',
              active: parsedBody.permissionStatus === 'granted',
              expiresAt: '2027-03-05T10:00:00.000Z',
              revokedAt:
                parsedBody.permissionStatus === 'granted'
                  ? null
                  : '2026-12-05T12:00:00.000Z',
              lastSeenAt: '2026-12-05T12:00:00.000Z',
              updatedAt: '2026-12-05T12:00:00.000Z',
            },
          }),
        };
      }
      if (path === '/me/notifications/evt-1/read' && init?.method === 'PATCH') {
        return {
          json: async () => ({
            notification: {
              id: 'evt-1',
              eventKey: 'notice:1:rev:2',
              category: 'favorites',
              reasonLabel: 'Aviso en tus favoritos · Facultad de Informática',
              title: 'Acceso norte en obras',
              body: 'Facultad de Informática: Paso cerrado temporalmente.',
              targetType: 'notice',
              targetId: 'notice-fdi-1',
              deepLinkPath: '/notices?noticeId=notice-fdi-1',
              deliveryStatus: 'suppressed_quiet_hours',
              readAt: '2026-12-05T12:01:00.000Z',
              createdAt: '2026-12-05T23:10:00.000Z',
            },
          }),
        };
      }
      return { json: async () => ({}) };
    });

    const onError = jest.fn();
    const onNotice = jest.fn();
    const view = await render(
      <NotificationsInboxPanel onError={onError} onNotice={onNotice} />,
    );

    await waitFor(() =>
      expect(
        view.getByText('Aviso en tus favoritos · Facultad de Informática'),
      ).toBeTruthy(),
    );
    expect(view.getByText(/Recibido en horario de silencio/)).toBeTruthy();
    expect(view.getByText(/Token •••4321/)).toBeTruthy();

    await fireEvent.press(view.getByTestId('open-notification-evt-1'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith('/notices?noticeId=notice-fdi-1'),
    );
    expect(mockRequest).toHaveBeenCalledWith('/me/notifications/evt-1/read', {
      method: 'PATCH',
    });

    await fireEvent.press(view.getByTestId('sync-current-device-button'));
    await waitFor(() =>
      expect(onNotice).toHaveBeenCalledWith(
        'Estado de permisos de este dispositivo sincronizado.',
      ),
    );

    // Simulate OS/browser revoking notification permission while in settings
    currentNotificationPermission = 'blocked';
    mockRequest.mockImplementationOnce(async () => ({
      json: async () => ({ pushChannelStatus: 'push_provider_unavailable', items: [] }),
    }));
    const lastSyncCall = mockRequest.mock.calls.find(
      (call) => call[0] === '/me/devices' && call[1]?.method === 'PUT',
    );
    const syncedInstId = JSON.parse(String(lastSyncCall?.[1]?.body)).installationId;
    mockRequest.mockImplementationOnce(async () => ({
      json: async () => ({
        devices: [
          {
            id: 'dev-synced',
            installationId: syncedInstId,
            platform: 'web',
            permissionStatus: 'granted',
            hasToken: false,
            tokenHint: null,
            label: 'Navegador web',
            active: true,
            expiresAt: '2027-03-05T10:00:00.000Z',
            revokedAt: null,
            lastSeenAt: '2026-12-05T12:00:00.000Z',
            updatedAt: '2026-12-05T12:00:00.000Z',
          },
        ],
      }),
    }));

    await act(async () => {
      for (const listener of appStateListeners) listener('active');
    });

    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(
        '/me/devices',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"permissionStatus":"blocked"'),
        }),
      ),
    );

    readStatusSpy.mockRestore();
    appStateSpy.mockRestore();
  });
});
