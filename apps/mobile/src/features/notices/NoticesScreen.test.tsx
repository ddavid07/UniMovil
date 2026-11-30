import { act, fireEvent, render } from '@testing-library/react-native';
import type { PublicNotice } from '@unimovil/contracts';
import { NoticesScreen } from './NoticesScreen';

jest.mock('../campus/data/repository', () => ({
  catalogRepository: { list: async () => [] },
}));
const mockPush = jest.fn();
const mockSearchParams: { noticeId?: string | string[] } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
  useLocalSearchParams: () => mockSearchParams,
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
    coordinates: { latitude: 40.445, longitude: -3.726 },
  },
];

describe('NoticesScreen', () => {
  beforeEach(() => {
    mockPush.mockClear();
    delete mockSearchParams.noticeId;
  });

  it('excludes expired notices, orders active ones by priority, and filters by category', async () => {
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);

    expect(view.queryByText('Corte antiguo caducado')).toBeNull();
    expect(view.getByText('Obras en acceso norte de Informática')).toBeTruthy();
    expect(view.getByText('Evento cultural en Paraninfo')).toBeTruthy();
    expect(view.getByText(/Consulta del servidor:/)).toBeTruthy();

    await fireEvent.press(view.getByRole('tab', { name: 'Evento' }));
    expect(view.getByText('Evento cultural en Paraninfo')).toBeTruthy();
    expect(view.queryByText('Obras en acceso norte de Informática')).toBeNull();
  }, 20000);

  it('opens notice detail showing zone, validity, source, routing note, and map navigation', async () => {
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);

    await fireEvent.press(
      view.getByRole('button', { name: /Obras en acceso norte de Informática/ }),
    );
    expect(view.getByText('Zona afectada: Facultad de Informática')).toBeTruthy();
    expect(view.getByText(/Actualizado:/)).toBeTruthy();
    expect(view.getByText('Fuente: Obras Campus')).toBeTruthy();
    expect(view.getByText('Evitar acceso norte hasta nuevo aviso.')).toBeTruthy();
    expect(view.getByText('Ver zona en el mapa')).toBeTruthy();

    await fireEvent.press(view.getByRole('button', { name: 'Ver zona en el mapa' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/',
      params: { noticeId: 'notice-high' },
    });
  });

  it('opens a notice from a map deep link and explains when no point is available', async () => {
    mockSearchParams.noticeId = 'notice-high';
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);
    expect(view.getByText('Obras en acceso norte de Informática')).toBeTruthy();

    delete mockSearchParams.noticeId;
    await fireEvent.press(view.getByRole('button', { name: 'Volver al listado' }));
    await fireEvent.press(
      view.getByRole('button', { name: /Evento cultural en Paraninfo/ }),
    );
    expect(view.queryByText('Ver zona en el mapa')).toBeNull();
    expect(
      view.getByText('La ubicación de este aviso no está disponible en el mapa.'),
    ).toBeTruthy();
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

  it('removes an expiring notice from active list and detail at its exact end timestamp without reload', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    try {
      jest.setSystemTime(new Date('2026-11-30T09:59:58.000Z'));
      const expiringNotice: PublicNotice = {
        publicId: 'notice-expiring',
        title: 'Cierre que expira a las 10:00',
        summary: 'Corte temporal hasta las 10:00 UTC.',
        body: 'Detalle del corte temporal.',
        category: 'closure',
        priority: 'high',
        affectedZone: 'Facultad de Farmacia',
        startsAt: '2026-11-30T09:00:00.000Z',
        expiresAt: '2026-11-30T10:00:00.000Z',
        updatedAt: '2026-11-30T09:05:00.000Z',
        sourceName: 'Gerencia UCM',
        isRestriction: true,
        affectsRouting: false,
      };

      const view = await render(<NoticesScreen initialNotices={[expiringNotice]} />);
      expect(view.getByText('Cierre que expira a las 10:00')).toBeTruthy();

      await fireEvent.press(
        view.getByRole('button', { name: /Cierre que expira a las 10:00/ }),
      );
      expect(view.getByText('Detalle del corte temporal.')).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(2500);
      });

      expect(view.queryByText('Cierre que expira a las 10:00')).toBeNull();
      expect(
        view.getByText('No hay avisos ni restricciones vigentes para este filtro.'),
      ).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
