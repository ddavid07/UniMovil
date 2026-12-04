import { CAMPUS_TRANSIT } from '../domain/transit';
import { catalogRepository } from './repository';

jest.mock('../../account/api-config', () => ({
  API_BASE_URL: 'http://localhost:3001/api',
}));

describe('public catalog repository', () => {
  it('returns the validated campus catalog', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await catalogRepository.accessibility()).toEqual([]);
    expect((await catalogRepository.categories()).map((c) => c.code)).toContain(
      'building',
    );
    const places = await catalogRepository.list();

    expect(places).toHaveLength(20);
    expect(places.every((place) => place.source.checkedAt === '2026-11-23')).toBe(true);
  });
  it('reads public collections, retains source metadata and honors category order', async () => {
    const category = {
      code: 'garden',
      name: 'Jardines',
      iconText: 'J',
      displayOrder: 2,
    };
    const place = {
      publicId: 'garden-1',
      name: 'Jardín',
      categoryCode: 'garden',
      categoryName: 'Jardines',
      aliases: [],
      coordinates: { latitude: 40.45, longitude: -3.72 },
      sourceName: 'Inventario',
      sourceReference: null,
      sourceLicense: null,
      checkedAt: '2025-01-01',
      isOutdated: true,
    };
    const fixtures: Record<string, unknown[]> = {
      categories: [
        category,
        { ...category, code: 'park', displayOrder: 1 },
        { ...category, status: 'draft' },
      ],
      places: [place, { ...place, publicId: 'hidden', status: 'deactivated' }],
      accessibility: [{ publicId: 'ramp', certaintyStatus: 'unknown' }],
    };
    jest.spyOn(globalThis, 'fetch').mockImplementation(
      async (url) =>
        ({
          ok: true,
          json: async () => ({ items: fixtures[String(url).split('/catalog/')[1]!] }),
        }) as Response,
    );
    expect((await catalogRepository.categories()).map((c) => c.code)).toEqual([
      'park',
      'garden',
    ]);
    expect(await catalogRepository.list()).toEqual([
      expect.objectContaining({
        id: 'garden-1',
        categoryName: 'Jardines',
        isOutdated: true,
        source: expect.objectContaining({
          name: 'Inventario',
          checkedAt: place.checkedAt,
        }),
      }),
    ]);
    expect(await catalogRepository.accessibility()).toEqual(fixtures.accessibility);
  });
  it('preserves an empty published catalog', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, json: async () => ({ items: [] }) } as Response);
    expect(await catalogRepository.list()).toEqual([]);
  });

  it('fetches public transit dataset, preserves deactivated empty feeds, and falls back to CAMPUS_TRANSIT in Modo A', async () => {
    const emptyTransitPayload = {
      source: {
        name: 'EMT Madrid',
        datasetUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
        license: 'Open Data Commons Attribution License',
        licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
        checkedAt: '2026-12-02T12:00:00.000Z',
        updatedAt: '2026-11-25T04:01:25.000Z',
        lastImportedAt: '2026-12-01T10:00:00.000Z',
        declaredServiceStart: '2026-11-24',
        declaredServiceEnd: '2027-12-31',
        validityState: 'valid',
        timeZone: 'Europe/Madrid',
        archiveSha256: 'a'.repeat(64),
        schedulesAreRealtime: false,
      },
      services: [],
      serviceExceptions: [],
      lines: [],
      stops: [],
    };

    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => emptyTransitPayload,
    } as Response);

    const publishedEmpty = await catalogRepository.transit();
    expect(publishedEmpty.lines).toEqual([]);
    expect(publishedEmpty.stops).toEqual([]);
    expect(publishedEmpty.source.lastImportedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(publishedEmpty.source.declaredServiceEnd).toBe('2027-12-31');

    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    const fallback = await catalogRepository.transit();
    expect(fallback).toBe(CAMPUS_TRANSIT);
    expect(fallback.lines.length).toBeGreaterThan(20);
  });
});
