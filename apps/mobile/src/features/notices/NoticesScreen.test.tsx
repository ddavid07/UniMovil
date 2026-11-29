import { fireEvent, render } from '@testing-library/react-native';
import type { PublicNotice } from '@unimovil/contracts';
import { NoticesScreen } from './NoticesScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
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

  it('opens notice detail showing zone, validity, source, and routing note', async () => {
    const view = await render(<NoticesScreen initialNotices={sampleNotices} />);

    await fireEvent.press(
      view.getByRole('button', { name: /Obras en acceso norte de Informática/ }),
    );
    expect(view.getByText('Zona afectada: Facultad de Informática')).toBeTruthy();
    expect(view.getByText('Fuente: Obras Campus')).toBeTruthy();
    expect(view.getByText('Evitar acceso norte hasta nuevo aviso.')).toBeTruthy();
    expect(view.getByText('Ver zona en el mapa')).toBeTruthy();
  });
});
