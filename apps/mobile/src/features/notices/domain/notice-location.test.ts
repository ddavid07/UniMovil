import type { PublicNotice } from '@unimovil/contracts';
import type { Place } from '../../campus/domain/places';
import { locateActiveNotices, resolveNoticeCoordinates } from './notice-location';

const place: Place = {
  id: 'campus-library',
  name: 'Biblioteca de Medicina',
  category: 'service',
  coordinates: { latitude: 40.444, longitude: -3.724 },
  aliases: [],
  source: {
    url: 'https://www.openstreetmap.org/node/1',
    license: 'ODbL-1.0',
    checkedAt: '2026-11-30',
  },
};

function makeNotice(overrides: Partial<PublicNotice> = {}): PublicNotice {
  return {
    publicId: 'notice-1',
    title: 'Cierre temporal',
    summary: 'Paso cerrado.',
    body: 'Usa el acceso alternativo.',
    category: 'closure',
    priority: 'high',
    affectedZone: 'Biblioteca de Medicina',
    startsAt: '2026-11-30T08:00:00.000Z',
    expiresAt: null,
    updatedAt: '2026-11-30T08:00:00.000Z',
    sourceName: 'UCM',
    isRestriction: true,
    affectsRouting: true,
    ...overrides,
  };
}

describe('notice map locations', () => {
  it('prefers notice coordinates and resolves a known place id as a fallback', () => {
    expect(
      resolveNoticeCoordinates(
        makeNotice({
          coordinates: { latitude: 40.45, longitude: -3.73 },
          placeId: place.id,
        }),
        [place],
      ),
    ).toEqual({ latitude: 40.45, longitude: -3.73 });
    expect(
      resolveNoticeCoordinates(makeNotice({ placeId: place.id }), [place]),
    ).toEqual(place.coordinates);
  });

  it('does not invent a map location and excludes notices outside their active window', () => {
    const active = makeNotice({ placeId: 'unknown-place' });
    const expired = makeNotice({
      publicId: 'notice-expired',
      coordinates: { latitude: 40.45, longitude: -3.73 },
      expiresAt: '2026-11-30T11:00:00.000Z',
    });

    expect(resolveNoticeCoordinates(active, [place])).toBeNull();
    expect(
      locateActiveNotices(
        [active, expired],
        [place],
        new Date('2026-11-30T12:00:00.000Z'),
      ),
    ).toEqual([]);
  });
});
