import { Text, Pressable } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { DEFAULT_USER_PREFERENCES, type UserPreferences } from '@unimovil/contracts';
import { PreferencesProvider, usePreferences } from './PreferencesProvider';

let mockUser: { id: string; email: string | null } | null = null;
const mockRequest = jest.fn();

jest.mock('../../features/account/AuthProvider', () => ({
  useAuth: () => ({
    user: mockUser,
    request: mockRequest,
  }),
}));

function TestHarness() {
  const { preferences, syncError, t, updatePreferences, resetPreferences } =
    usePreferences();
  return (
    <>
      <Text testID="lang-value">{preferences.language}</Text>
      <Text testID="unit-value">{preferences.distanceUnit}</Text>
      <Text testID="nav-account-label">{t('navAccount')}</Text>
      <Text testID="sync-error">{syncError}</Text>
      <Pressable
        testID="switch-en"
        onPress={() =>
          void updatePreferences({ language: 'en', distanceUnit: 'imperial' })
        }
      />
      <Pressable
        testID="reset-presentation"
        onPress={() => void resetPreferences('presentation')}
      />
    </>
  );
}

describe('PreferencesProvider (HU-062, HU-063, HU-065)', () => {
  beforeEach(() => {
    mockUser = null;
    mockRequest.mockReset();
  });

  it('persists anonymous presentation preferences locally and switches language cleanly', async () => {
    const screen = await render(
      <PreferencesProvider>
        <TestHarness />
      </PreferencesProvider>,
    );
    expect(screen.getByTestId('lang-value').props.children).toBe('es');
    expect(screen.getByTestId('nav-account-label').props.children).toBe('Cuenta');

    await act(async () => {
      fireEvent.press(screen.getByTestId('switch-en'));
    });

    expect(screen.getByTestId('lang-value').props.children).toBe('en');
    expect(screen.getByTestId('unit-value').props.children).toBe('imperial');
    expect(screen.getByTestId('nav-account-label').props.children).toBe('Account');
    expect(mockRequest).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(screen.getByTestId('reset-presentation'));
    });
    expect(screen.getByTestId('lang-value').props.children).toBe('es');
  });

  it('syncs server preferences when signed in and sends expectedRevision', async () => {
    mockUser = { id: 'user-1', email: 'alice@example.test' };
    const initialPrefs: UserPreferences = {
      ...DEFAULT_USER_PREFERENCES,
      revision: 3,
      updatedAt: '2026-12-04T12:00:00.000Z',
    };
    const updatedPrefs: UserPreferences = {
      ...initialPrefs,
      language: 'en',
      distanceUnit: 'imperial',
      revision: 4,
      updatedAt: '2026-12-04T12:01:00.000Z',
    };

    mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === '/me/preferences' && init?.method === 'PATCH') {
        expect(JSON.parse(String(init.body)).expectedRevision).toBe(3);
        return { json: async () => ({ preferences: updatedPrefs }) };
      }
      if (path === '/me/preferences') {
        return { json: async () => ({ preferences: initialPrefs }) };
      }
      if (path === '/me/saved-routes') return { json: async () => ({ routes: [] }) };
      if (path === '/me/history') return { json: async () => ({ entries: [] }) };
      return { json: async () => ({}) };
    });

    const screen = await render(
      <PreferencesProvider>
        <TestHarness />
      </PreferencesProvider>,
    );

    await waitFor(() => {
      expect(mockRequest).toHaveBeenCalledWith('/me/preferences');
    });

    await act(async () => {
      fireEvent.press(screen.getByTestId('switch-en'));
    });

    expect(screen.getByTestId('lang-value').props.children).toBe('en');
    expect(mockRequest).toHaveBeenCalledWith(
      '/me/preferences',
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
