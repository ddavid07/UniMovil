import { render } from '@testing-library/react-native';
import { AccountScreen } from './AccountScreen';
jest.mock('expo-router', () => ({ Link: jest.requireActual('react-native').Text }));
jest.mock('../campus/data/repository', () => ({
  catalogRepository: { list: async () => [] },
}));
const mockUser = { email: 'user@example.org' };
const mockRequest = async (path: string) => ({
  json: async () =>
    path === '/me'
      ? {}
      : { favorites: [{ id: 'fav', resourceId: 'retired', resourceType: 'place' }] },
});
jest.mock('./AuthProvider', () => ({
  useAuth: () => ({ user: mockUser, request: mockRequest }),
}));
it('keeps a deactivated place in saved favorites without a destination action', async () => {
  const screen = await render(<AccountScreen />);
  expect(
    await screen.findByText('Lugar no disponible / desactivado (retired)'),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: /retired/ })).toBeNull();
});
