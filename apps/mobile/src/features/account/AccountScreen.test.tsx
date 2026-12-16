import { fireEvent, render, within } from '@testing-library/react-native';
import { AccountScreen } from './AccountScreen';
jest.mock('expo-router', () => ({ Link: jest.requireActual('react-native').Text }));
jest.mock('../campus/data/repository', () => ({
  catalogRepository: { list: async () => [] },
}));

const mockRequest = jest.fn<
  Promise<{ json: () => Promise<unknown> }>,
  [string, RequestInit?]
>(async (path: string) => ({
  json: async () =>
    path === '/me'
      ? {}
      : { favorites: [{ id: 'fav', resourceId: 'retired', resourceType: 'place' }] },
}));
const mockSignUp = jest.fn<Promise<string>, [string, string]>();
const mockSignIn = jest.fn<Promise<void>, [string, string]>();
const mockRequestRecovery = jest.fn<Promise<void>, [string]>();

let mockUser: { email: string } | null = { email: 'user@example.org' };

jest.mock('./AuthProvider', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    signUp: mockSignUp,
    signIn: mockSignIn,
    signOut: jest.fn(),
    requestRecovery: mockRequestRecovery,
    request: mockRequest,
    refresh: jest.fn(),
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { email: 'user@example.org' };
});

it('keeps a deactivated place in saved favorites without a destination action', async () => {
  const screen = await render(<AccountScreen />);
  expect(
    await screen.findByText('Lugar no disponible / desactivado (retired)'),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: /retired/ })).toBeNull();
});

it('shows inline feedback and retry inside the auth card when sign-up fails, preserving inputs', async () => {
  mockUser = null;
  mockSignUp
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce('Cuenta creada. Revisa tu correo.');

  const screen = await render(<AccountScreen />);
  const authCard = screen.getByTestId('auth-form-card');

  await fireEvent.press(within(authCard).getByRole('button', { name: 'Crear cuenta' }));
  await fireEvent.changeText(
    within(authCard).getByLabelText('Correo electrónico'),
    'student@example.test',
  );
  await fireEvent.changeText(
    within(authCard).getByLabelText('Contraseña'),
    'LocalTestPass123',
  );
  await fireEvent.press(within(authCard).getByRole('button', { name: 'Crear cuenta' }));

  const feedback = await within(authCard).findByTestId('auth-form-feedback');
  expect(within(feedback).getByTestId('state-network')).toBeTruthy();
  expect(within(authCard).getByLabelText('Correo electrónico').props.value).toBe(
    'student@example.test',
  );
  expect(within(authCard).getByLabelText('Contraseña').props.value).toBe(
    'LocalTestPass123',
  );

  await fireEvent.press(within(feedback).getByRole('button', { name: 'Reintentar' }));

  expect(mockSignUp).toHaveBeenCalledTimes(2);
  expect(
    await within(authCard).findByText('Cuenta creada. Revisa tu correo.'),
  ).toBeTruthy();
  expect(within(authCard).getByLabelText('Correo electrónico').props.value).toBe('');
  expect(within(authCard).getByLabelText('Contraseña').props.value).toBe('');
});

it('clears stale inline auth errors when switching form mode', async () => {
  mockUser = null;
  mockSignIn.mockRejectedValueOnce(new TypeError('Failed to fetch'));

  const screen = await render(<AccountScreen />);
  const authCard = screen.getByTestId('auth-form-card');

  await fireEvent.press(
    within(authCard).getByRole('button', { name: 'Iniciar sesión' }),
  );
  expect(await within(authCard).findByTestId('auth-form-feedback')).toBeTruthy();

  await fireEvent.press(within(authCard).getByRole('button', { name: 'Crear cuenta' }));
  expect(within(authCard).queryByTestId('auth-form-feedback')).toBeNull();
});

it('shows inline profile and delete-account feedback inside their own cards when signed in', async () => {
  mockRequest.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === '/me' && init?.method === 'PATCH') {
      return { json: async () => ({ relationship: 'student' }) };
    }
    if (path === '/me' && init?.method === 'DELETE') {
      throw new TypeError('Failed to fetch');
    }
    return {
      json: async () => (path === '/me' ? { relationship: null } : { favorites: [] }),
    };
  });

  const screen = await render(<AccountScreen />);
  const profileCard = await screen.findByTestId('profile-session-card');

  await fireEvent.press(within(profileCard).getByRole('radio', { name: 'Estudiante' }));
  expect(
    await within(profileCard).findByTestId('profile-feedback-notice'),
  ).toBeTruthy();

  const deleteCard = screen.getByTestId('delete-account-card');
  await fireEvent.press(
    within(deleteCard).getByRole('button', { name: 'Eliminar mi cuenta' }),
  );
  await fireEvent.press(
    within(deleteCard).getByRole('button', { name: 'Confirmar eliminación' }),
  );

  const deleteFeedback = await within(deleteCard).findByTestId(
    'delete-account-feedback',
  );
  expect(within(deleteFeedback).getByTestId('state-network')).toBeTruthy();
  expect(
    within(deleteFeedback).getByRole('button', { name: 'Reintentar' }),
  ).toBeTruthy();
});
