import { router } from 'expo-router';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { PreferencesProvider } from '../../shared/preferences/PreferencesProvider';
import { AuthCallbackScreen } from './AuthCallbackScreen';

let mockParams: { code?: string; type?: string } = {};
const mockExchangeCodeForSession = jest.fn();
const mockRequest = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('./AuthProvider', () => ({
  useAuth: () => ({
    user: null,
    request: mockRequest,
  }),
}));

jest.mock('./supabase-client', () => ({
  getMobileSupabaseClient: () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  }),
}));

describe('AuthCallbackScreen (HU-003, HU-094, HU-100)', () => {
  beforeEach(() => {
    mockParams = {};
    mockExchangeCodeForSession.mockReset();
    jest.mocked(router.replace).mockReset();
  });

  it('exchanges valid native code and redirects to /reset-password on recovery flow', async () => {
    mockParams = { code: 'valid-code', type: 'recovery' };
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });

    await render(
      <PreferencesProvider>
        <AuthCallbackScreen />
      </PreferencesProvider>,
    );

    await waitFor(() => {
      expect(mockExchangeCodeForSession).toHaveBeenCalledWith('valid-code');
      expect(router.replace).toHaveBeenCalledWith('/reset-password');
    });
  });

  it('renders semantic alert and recovery action to /account when callback code fails', async () => {
    mockParams = { code: 'expired-code' };
    mockExchangeCodeForSession.mockResolvedValueOnce({
      error: new Error('expired'),
    });

    const view = await render(
      <PreferencesProvider>
        <AuthCallbackScreen />
      </PreferencesProvider>,
    );

    expect(
      await view.findByText(
        'El enlace ya no es válido. Solicita uno nuevo desde tu cuenta.',
      ),
    ).toBeTruthy();
    expect(view.getByRole('alert')).toBeTruthy();

    await fireEvent.press(view.getByTestId('auth-callback-go-account'));
    expect(router.replace).toHaveBeenCalledWith('/account');
  });
});
