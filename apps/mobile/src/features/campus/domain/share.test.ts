import { CAMPUS_TRANSIT } from './transit';
import type { Place } from './places';
import {
  createPlaceShareLink,
  createRouteShareLink,
  parseCampusShareParams,
  resolveSharedEndpoint,
} from './share';

const SAMPLE_PLACE: Place = {
  id: 'facultad-informatica',
  name: 'Facultad de Informática',
  category: 'building',
  categoryName: 'Edificios',
  coordinates: { latitude: 40.4526, longitude: -3.7335 },
  aliases: [],
  source: {
    name: 'OpenStreetMap',
    url: 'https://www.openstreetmap.org',
    license: 'ODbL-1.0',
    checkedAt: '2026-11-26',
  },
  isOutdated: false,
};

describe('campus public share link helpers (HU-017, HU-066)', () => {
  it('builds and parses place share links without personal fields', () => {
    const url = createPlaceShareLink(SAMPLE_PLACE.id);
    const params = Object.fromEntries(new URL(url).searchParams.entries());
    expect(params).toEqual({
      v: '1',
      share: 'place',
      placeId: 'facultad-informatica',
    });
    expect(parseCampusShareParams(params)).toEqual({
      kind: 'place',
      placeId: 'facultad-informatica',
    });
  });

  it('builds, parses and resolves route share links against active catalog and transit stops', () => {
    const firstStop = CAMPUS_TRANSIT.stops[0]!;
    const url = createRouteShareLink({
      origin: {
        kind: 'stop',
        ref: firstStop.id,
        label: firstStop.name,
        coordinates: firstStop.coordinates,
      },
      destination: {
        kind: 'place',
        ref: SAMPLE_PLACE.id,
        label: SAMPLE_PLACE.name,
        coordinates: SAMPLE_PLACE.coordinates,
      },
      mode: 'transit',
    });
    const parsed = parseCampusShareParams(
      Object.fromEntries(new URL(url).searchParams.entries()),
    );
    expect(parsed.kind).toBe('route');
    if (parsed.kind !== 'route') return;

    const resolvedOrigin = resolveSharedEndpoint(
      parsed.origin,
      [SAMPLE_PLACE],
      CAMPUS_TRANSIT,
    );
    const resolvedDestination = resolveSharedEndpoint(
      parsed.destination,
      [SAMPLE_PLACE],
      CAMPUS_TRANSIT,
    );
    expect(resolvedOrigin).toEqual({
      status: 'resolved',
      placeId: `emt-stop-${firstStop.id}`,
    });
    expect(resolvedDestination).toEqual({
      status: 'resolved',
      placeId: SAMPLE_PLACE.id,
    });
  });

  it('marks deactivated or missing endpoints as unavailable and rejects invalid params', () => {
    expect(
      resolveSharedEndpoint(
        {
          kind: 'place',
          ref: 'retired-place',
          label: 'Edificio retirado',
        },
        [SAMPLE_PLACE],
        CAMPUS_TRANSIT,
      ),
    ).toEqual({ status: 'unavailable' });

    expect(parseCampusShareParams({ v: '2', share: 'place', placeId: 'x' }).kind).toBe(
      'invalid',
    );
  });
});
