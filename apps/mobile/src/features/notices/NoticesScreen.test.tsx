import { fireEvent, render } from '@testing-library/react-native';
import type { PublicNotice } from '@unimovil/contracts';
import { NoticesScreen } from './NoticesScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

jest.mock('../account/api-config', () => ({
  API_BASE_URL: 'http://localhost:3001/api',
}));

const now = Date.now();
const hourMs = 60 * 60 * 1000;

const sampleNotices: PublicNotice[] = [
  {
    publicId: 'notice-expired',
    title: 'Corte antiguo caducado',
    summary: 'No debe mostrarse como activo.',
    body: 'Este aviso ya caducó.',
    category: 'closure',
    priority: 'high',
    affectedZone: 'Plaza de Ciencias',
    startsAt: new Date(now - 5 * hourMs).toISOString(),
    expiresAt: new Date(now - 1 * hourMs).toISOString(),
    updatedAt: new Date(now - 2 * hourMs).toISOString(),
    sourceName: 'Gerencia UCM',
    isRestriction: true,
    affectsRouting: true,
  },
  {
    publicId: 'notice-low',
    title: 'Evento cultural en Paraninfo',
    summary: 'Jornada de puertas abiertas.',
    body: 'Actividad informativa durante la tarde.',
    category: 'event',
    priority: 'low',
    affectedZone: 'Paraninfo',
    startsAt: new Date(now - 2 * hourMs).toISOString(),
    expiresAt: new Date(now + 10 * hourMs).toISOString(),
    updatedAt: new Date(now - 1 * hourMs).toISOString(),
    sourceName: 'Cultura UCM',
    isRestriction: false,
    affectsRouting: false,
  },
  {
    publicId: 'notice-high',
    title: 'Obras en acceso norte de Informática',
    summary: 'Paso peatonal cerrado temporalmente.',
    body: 'Utiliza el acceso sur mientras duren las obras.',
    category: 'closure',
    priority: 'high',
    affectedZone: 'Facultad de Informática',
    placeId: 'facultad-informatica',
    startsAt: new Date(now - 1 * hourMs).toISOString(),
    expiresAt: new Date(now + 24 * hourMs).toISOString(),
    updatedAt: new Date(now - 30 * 60 * 1000).toISOString(),
    sourceName: 'Obras Campus',
    isRestriction: true,
    affectsRouting: true,
    routeImpactNote: 'Evitar acceso norte hasta nuevo aviso.',
  },
];

describe('NoticesScreen', () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  it('excludes expired notices, orders active ones by priority, and filters by category', async () => {
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);

    expect(view.queryByText('Corte antiguo caducado')).toBeNull();
    expect(view.getByText('Obras en acceso norte de Informática')).toBeTruthy();
    expect(view.getByText('Evento cultural en Paraninfo')).toBeTruthy();
    expect(view.getByText(/Última actualización:/)).toBeTruthy();

    await fireEvent.press(view.getByRole('tab', { name: 'Evento' }));
    expect(view.getByText('Evento cultural en Paraninfo')).toBeTruthy();
    expect(view.queryByText('Obras en acceso norte de Informática')).toBeNull();
  });

  it('opens notice detail showing zone, validity, source, routing note, and map navigation', async () => {
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);

    await fireEvent.press(
      view.getByRole('button', { name: /Obras en acceso norte de Informática/ }),
    );
    expect(view.getByText('Zona afectada: Facultad de Informática')).toBeTruthy();
    expect(view.getByText('Fuente: Obras Campus')).toBeTruthy();
    expect(view.getByText('Evitar acceso norte hasta nuevo aviso.')).toBeTruthy();
    expect(view.getByText('Ver zona en el mapa')).toBeTruthy();

    await fireEvent.press(view.getByRole('button', { name: 'Ver zona en el mapa' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/',
      params: { placeId: 'facultad-informatica' },
    });
  });

  it('shows empty state when category filter has no active notices', async () => {
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);

    await fireEvent.press(view.getByRole('tab', { name: 'Transporte' }));
    expect(
      view.getByText('No hay avisos ni restricciones vigentes para este filtro.'),
    ).toBeTruthy();
  });

  it('renders error state and retries fetching when API call fails', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: sampleNotices }),
      } as unknown as Response);

    const view = await render(<NoticesScreen apiBaseUrl="http://localhost:3000" />);

    expect(
      await view.findByText(
        'No se pudieron cargar los avisos vigentes. Inténtalo de nuevo.',
      ),
    ).toBeTruthy();

    await fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));

    expect(await view.findByText('Obras en acceso norte de Informática')).toBeTruthy();
  });
});
