import { Alert } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { userPreferencesPatchSchema } from '@unimovil/contracts';
import { FALLBACK_PREFERENCES } from '../../shared/preferences/PreferencesContext';
import { PreferencesProvider } from '../../shared/preferences/PreferencesProvider';
import { PreferencesPanel } from './PreferencesPanel';
import { devicePermissionsGateway } from './permissions';

const mockUser = { id: 'qa-account', email: null };
const mockRequest = jest.fn();
jest.mock('./AuthProvider', () => ({
  useAuth: () => ({ user: mockUser, request: mockRequest }),
}));

const onError = jest.fn();
const onNotice = jest.fn();
async function openPanel() {
  await render(
    <PreferencesProvider>
      <PreferencesPanel signedIn onError={onError} onNotice={onNotice} />
    </PreferencesProvider>,
  );
}

describe('PreferencesPanel', () => {
  jest.setTimeout(20_000);
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(devicePermissionsGateway, 'readStatus').mockResolvedValue({
      location: 'granted',
      locationServicesEnabled: true,
      notifications: 'unsupported',
    });
    let preferences = { ...FALLBACK_PREFERENCES, notifyGeneralAlerts: true };
    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/me/preferences' && init?.method === 'PATCH') {
        const parsed = userPreferencesPatchSchema.safeParse(
          JSON.parse(String(init.body)),
        );
        if (!parsed.success)
          throw new Error('Las horas deben ser válidas y distintas.');
        preferences = {
          ...preferences,
          ...parsed.data,
          revision: preferences.revision + 1,
        };
      }
      if (path === '/me/preferences/reset') {
        expect(JSON.parse(String(init?.body))).toEqual({
          section: 'presentation',
          expectedRevision: preferences.revision,
        });
        preferences = {
          ...preferences,
          language: 'es',
          distanceUnit: 'metric',
          timeFormat: '24h',
        };
      }
      return { json: async () => ({ preferences }) };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('switches language, units and clock format, then resets presentation alone', async () => {
    await openPanel();
    for (const name of ['English', 'Imperial (ft / mi)', '12-hour (2:30 PM)']) {
      await fireEvent.press(screen.getByRole('radio', { name }));
      expect(screen.getByRole('radio', { name, checked: true })).toBeTruthy();
    }
    expect(screen.getByText('Distance units')).toBeTruthy();
    const dialog = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _message, buttons) =>
        buttons?.find((button) => button.style === 'destructive')?.onPress?.(),
      );
    await fireEvent.press(
      screen.getByRole('button', { name: /Reset section · Language/ }),
    );
    expect(dialog).toHaveBeenCalledTimes(1);
    for (const name of ['Español (base)', 'Métrico (m / km)', '24 horas (14:30)']) {
      expect(screen.getByRole('radio', { name, checked: true })).toBeTruthy();
    }
    expect(
      screen.getByRole('switch', { name: /Alertas generales/, checked: true }),
    ).toBeTruthy();
  });

  it('accepts overnight quiet hours and reports equal endpoints without success feedback', async () => {
    await openPanel();
    await fireEvent.press(
      screen.getByRole('switch', {
        name: /Activar horario de silencio/,
        checked: false,
      }),
    );
    expect(
      screen.getByRole('switch', {
        name: /Activar horario de silencio/,
        checked: true,
      }),
    ).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      '/me/preferences',
      expect.objectContaining({
        body: JSON.stringify({
          quietHoursEnabled: true,
          quietHoursStart: '22:00',
          quietHoursEnd: '08:00',
          expectedRevision: 1,
        }),
      }),
    );
    mockRequest.mockClear();
    await fireEvent.changeText(screen.getByLabelText('Fin (HH:MM)'), '22:00');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Guardar horario de silencio' }),
    );
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/distint/));
    expect(onNotice).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['granted', 'Concedido'],
    ['denied', 'Denegado'],
    ['blocked', 'Bloqueado / revocado en ajustes'],
    ['unsupported', 'No disponible en esta superficie'],
  ] as const)(
    'explains %s permission and keeps the inbox available',
    async (status, label) => {
      jest.mocked(devicePermissionsGateway.readStatus).mockResolvedValue({
        location: status,
        locationServicesEnabled: true,
        notifications: status,
      });
      await openPanel();
      const card = within(screen.getByTestId('notifications-permission-card'));
      expect(card.getByText(label)).toBeTruthy();
      expect(card.getByText(/el buzón sigue disponible dentro de la app/)).toBeTruthy();
      const request = card.queryByRole('button', {
        name: 'Solicitar permiso de avisos',
      });
      if (status === 'unsupported') expect(request).toBeNull();
      else expect(request).toBeTruthy();
      expect(
        within(screen.getByTestId('location-permission-card')).getByText(label),
      ).toBeTruthy();
    },
  );
});
