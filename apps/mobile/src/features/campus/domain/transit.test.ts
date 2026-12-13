import {
  CAMPUS_TRANSIT,
  calculateTransitRoute,
  effectiveTransitValidityState,
  formatTransitServicePeriod,
  getLineStops,
  linesServingStop,
  parseTransitDataset,
  transitRecordProvenanceLabel,
  transitStopAsPlace,
  upcomingDeparturesForStop,
} from './transit';

describe('campus transit data', () => {
  it('loads dated EMT lines, ordered campus stops, and static schedules', () => {
    expect(CAMPUS_TRANSIT.lines.length).toBeGreaterThan(20);
    expect(CAMPUS_TRANSIT.stops.length).toBeGreaterThan(50);
    expect(CAMPUS_TRANSIT.source.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(CAMPUS_TRANSIT.source.schedulesAreRealtime).toBe(false);
    expect(CAMPUS_TRANSIT.lines.every((line) => line.patterns.length > 0)).toBe(true);
  });

  it('returns direction-specific ordered stops and finds lines serving a stop', () => {
    const line = CAMPUS_TRANSIT.lines.find(
      (candidate) => candidate.patterns.length > 1,
    )!;
    const pattern = line.patterns[0]!;
    const orderedStops = getLineStops(line, CAMPUS_TRANSIT.stops, pattern.id);

    expect(orderedStops.map((stop) => stop.id)).toEqual(pattern.stopIds);
    expect(linesServingStop(orderedStops[0]!, CAMPUS_TRANSIT.lines)).toContain(line);
  });

  it('returns next scheduled departures for services active on the selected date', () => {
    const now = new Date('2026-11-25T06:00:00.000Z');
    const stop = CAMPUS_TRANSIT.stops.find(
      (candidate) => upcomingDeparturesForStop(candidate.id, now).length > 0,
    );
    expect(stop).toBeDefined();
    const departures = upcomingDeparturesForStop(stop!.id, now);

    expect(departures.length).toBeGreaterThan(0);
    expect(departures[0]!.minutesUntil).toBeGreaterThanOrEqual(0);
    expect(departures[0]!.lineReference).toBeTruthy();
  });

  it('finds a direct scheduled bus route with walking access legs', () => {
    const line = CAMPUS_TRANSIT.lines.find((candidate) =>
      candidate.patterns.some(
        (pattern) => pattern.stopIds.length > 1 && pattern.trips.length > 0,
      ),
    )!;
    const pattern = line.patterns.find(
      (candidate) => candidate.stopIds.length > 1 && candidate.trips.length > 0,
    )!;
    const origin = CAMPUS_TRANSIT.stops.find((stop) => stop.id === pattern.stopIds[0])!;
    const destination = CAMPUS_TRANSIT.stops.find(
      (stop) => stop.id === pattern.stopIds[pattern.stopIds.length - 1],
    )!;
    const route = calculateTransitRoute(
      origin.coordinates,
      destination.coordinates,
      new Date('2026-11-25T05:30:00.000Z'),
    );

    expect(route).not.toBeNull();
    expect(route?.lineReference).toBeTruthy();
    expect(route?.transfers).toBe(0);
    expect(route?.walkingToStopDistanceMeters).toBeGreaterThanOrEqual(0);
    expect(route?.walkingFromStopDistanceMeters).toBeGreaterThanOrEqual(0);
    expect(route?.durationMinutes).toBeGreaterThan(0);
  });

  it('does not invent a transit route beyond the campus stop coverage', () => {
    expect(
      calculateTransitRoute(
        { latitude: 40.4168, longitude: -3.7038 },
        { latitude: 40.4169, longitude: -3.704 },
        new Date('2026-11-25T06:00:00.000Z'),
      ),
    ).toBeNull();
  });

  it('provides route-compatible stops under their source license', () => {
    const place = transitStopAsPlace(CAMPUS_TRANSIT.stops[0]!);

    expect(place.category).toBe('transport');
    expect(place.id).toContain(CAMPUS_TRANSIT.stops[0]!.id);
    expect(place.source.license).toBe('Open Data Commons Attribution License');
    expect(place.coordinates).toEqual(CAMPUS_TRANSIT.stops[0]!.coordinates);
  });

  it('rejects unknown stops, missing source details, and duplicate stops', () => {
    expect(() => parseTransitDataset({})).toThrow('fuente válida');
    expect(() =>
      parseTransitDataset({
        ...CAMPUS_TRANSIT,
        lines: [{ ...CAMPUS_TRANSIT.lines[0]!, stopIds: ['missing'] }],
      }),
    ).toThrow('línea inválida');
    expect(() =>
      parseTransitDataset({
        ...CAMPUS_TRANSIT,
        stops: [...CAMPUS_TRANSIT.stops, CAMPUS_TRANSIT.stops[0]],
      }),
    ).toThrow('paradas duplicadas');
  });

  it('filters by lineId before applying the 3-departure limit at Cristo Rey 4514', () => {
    const mondayMorning = new Date('2026-11-30T06:06:16.000Z'); // 07:06:16 Europe/Madrid
    const line44 = CAMPUS_TRANSIT.lines.find((item) => item.reference === '44')!;
    const generalDepartures = upcomingDeparturesForStop('4514', mondayMorning);
    const line44Departures = upcomingDeparturesForStop(
      '4514',
      mondayMorning,
      CAMPUS_TRANSIT,
      3,
      line44.id,
    );

    expect(generalDepartures.length).toBe(3);
    expect(generalDepartures.every((item) => item.lineReference !== '44')).toBe(true);
    expect(line44Departures.length).toBeGreaterThan(0);
    expect(line44Departures[0]?.lineId).toBe(line44.id);
    expect(line44Departures[0]?.lineReference).toBe('44');
    expect(line44Departures[0]?.scheduledTime).toBe('07:10');
  });

  it('includes next-day morning departures across midnight in the 24h window', () => {
    const beforeMidnight = new Date('2026-11-30T22:59:59.000Z'); // 23:59:59 Europe/Madrid
    const afterMidnight = new Date('2026-11-30T23:00:01.000Z'); // 00:00:01 Dec 1 Europe/Madrid

    const listBefore = upcomingDeparturesForStop('4514', beforeMidnight);
    const listAfter = upcomingDeparturesForStop('4514', afterMidnight);

    expect(listBefore.length).toBe(3);
    expect(listAfter.length).toBe(3);
    expect(listBefore.some((item) => item.scheduledTime.startsWith('05:35'))).toBe(
      true,
    );
    expect(listAfter.some((item) => item.scheduledTime.startsWith('05:35'))).toBe(true);
  });

  it('constructs walkingFromStop geometry in forward order from alighting stop to destination', () => {
    const farmacia = { latitude: 40.4453085, longitude: -3.7263362 };
    const medicina = { latitude: 40.4439831, longitude: -3.7241701 };
    const morning = new Date('2026-11-30T08:00:00.000Z');
    const route = calculateTransitRoute(farmacia, medicina, morning);
    expect(route).not.toBeNull();
    if (!route) return;

    const coords = route.walkingFromStop.coordinates;
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const sqDist = (
      a: { latitude: number; longitude: number },
      b: { latitude: number; longitude: number },
    ) => (a.latitude - b.latitude) ** 2 + (a.longitude - b.longitude) ** 2;

    expect(sqDist(first, route.destinationStop.coordinates)).toBeLessThan(
      sqDist(first, medicina),
    );
    expect(sqDist(last, medicina)).toBeLessThan(
      sqDist(last, route.destinationStop.coordinates),
    );
  });

  it('finds daytime Line U for Bellas Artes to bicicum and avoids recommending distant night buses', () => {
    const bellasArtes = { latitude: 40.4392759, longitude: -3.7335048 };
    const bicicum = { latitude: 40.4504527, longitude: -3.7254537 };

    const weekdayMorning = calculateTransitRoute(
      bellasArtes,
      bicicum,
      new Date('2026-12-01T09:52:00.000Z'),
    );
    expect(weekdayMorning).not.toBeNull();
    expect(weekdayMorning?.lineReference).toBe('U');
    expect(weekdayMorning?.waitMinutes).toBeLessThanOrEqual(60);
    expect(weekdayMorning?.rideSegments.length).toBeGreaterThan(0);
    const lastSegment =
      weekdayMorning!.rideSegments[weekdayMorning!.rideSegments.length - 1]!;
    const rideEnd = lastSegment[lastSegment.length - 1]!;
    expect(
      Math.hypot(
        rideEnd.latitude - weekdayMorning!.destinationStop.coordinates.latitude,
        rideEnd.longitude - weekdayMorning!.destinationStop.coordinates.longitude,
      ),
    ).toBeLessThan(0.002);

    const line82 = CAMPUS_TRANSIT.lines.find((line) => line.reference === '82');
    const multiShapePattern = line82?.patterns.find(
      (pattern) => pattern.shapes.length > 1 && pattern.stopIds.length > 1,
    );
    expect(multiShapePattern).toBeDefined();
    if (multiShapePattern) {
      const originStop = CAMPUS_TRANSIT.stops.find(
        (stop) => stop.id === multiShapePattern.stopIds[0],
      )!;
      const destStop = CAMPUS_TRANSIT.stops.find(
        (stop) =>
          stop.id === multiShapePattern.stopIds[multiShapePattern.stopIds.length - 1],
      )!;
      const route82 = calculateTransitRoute(
        originStop.coordinates,
        destStop.coordinates,
        new Date('2026-12-01T09:52:00.000Z'),
      );
      expect(route82).not.toBeNull();
      expect(route82?.rideSegments.length).toBeGreaterThanOrEqual(1);
      expect(route82?.durationMinutes).toBeLessThanOrEqual(90);
    }

    const saturdayMorning = calculateTransitRoute(
      bellasArtes,
      bicicum,
      new Date('2026-12-05T09:52:00.000Z'),
    );
    expect(saturdayMorning).not.toBeNull();
    expect(saturdayMorning?.lineReference).toBe('82');
    expect(saturdayMorning?.waitMinutes).toBeLessThanOrEqual(60);

    const lateEveningWithoutNightBusWait = calculateTransitRoute(
      bellasArtes,
      bicicum,
      new Date('2026-12-07T04:30:00.000Z'),
    );
    expect(lateEveningWithoutNightBusWait).toBeNull();
  });

  it('falls back to walkable stops within 900m when closer non-connecting stops fill the first tier', () => {
    const bicicum = { latitude: 40.4504527, longitude: -3.7254537 };
    const etsamParking = { latitude: 40.4393587, longitude: -3.7308969 };
    const bellasArtes = { latitude: 40.4392759, longitude: -3.7335048 };

    const sundayEtsam = calculateTransitRoute(
      bicicum,
      etsamParking,
      new Date('2026-12-13T14:50:00.000Z'),
    );
    expect(sundayEtsam).not.toBeNull();
    expect(sundayEtsam?.lineReference).toBe('82');
    expect(sundayEtsam?.destinationStop.id).toBe('1685');

    const sundayBellas = calculateTransitRoute(
      bicicum,
      bellasArtes,
      new Date('2026-12-13T14:50:00.000Z'),
    );
    expect(sundayBellas).not.toBeNull();
    expect(sundayBellas?.lineReference).toBe('82');
    expect(sundayBellas?.destinationStop.id).toBe('1685');

    const weekdayBellas = calculateTransitRoute(
      bicicum,
      bellasArtes,
      new Date('2026-12-14T09:00:00.000Z'),
    );
    expect(weekdayBellas).not.toBeNull();
    expect(weekdayBellas?.lineReference).toBe('U');
    expect(weekdayBellas?.destinationStop.id).toBe('2415');
  });

  it('prefers Tier-1 closer stops when available, falls back past 14 crowding stops, and rejects backwards rides', () => {
    const originCoord = { latitude: 40.4504527, longitude: -3.7254537 };
    const destCoord = { latitude: 40.4392759, longitude: -3.7335048 };
    const makeStop = (
      id: string,
      latitude: number,
      longitude: number,
    ): ReturnType<typeof parseTransitDataset>['stops'][number] => ({
      id,
      name: `Parada ${id}`,
      reference: id,
      coordinates: { latitude, longitude },
      url: '',
    });

    // 15 closer non-connecting stops near destination (rank 1..15 within 450m)
    const crowdingStops = Array.from({ length: 15 }, (_, index) =>
      makeStop(
        `crowd-${index}`,
        destCoord.latitude + 0.0002 + index * 0.00015,
        destCoord.longitude,
      ),
    );
    const originStop = makeStop('stop-origin', 40.4502, -3.7274); // walkable near bicicum
    const tier1DestStop = makeStop('stop-tier1', 40.4395, -3.7331); // very close to dest
    const tier2DestStop = makeStop('stop-tier2', 40.4405, -3.72683); // ~580m away (rank > 14)
    const backwardsDestStop = makeStop('stop-backwards', 40.44561, -3.7273); // farther from dest than originStop

    const baseDataset = {
      source: {
        name: 'Sintético TDD',
        datasetUrl: 'https://example.invalid/gtfs',
        license: 'ODbL-1.0',
        licenseUrl: 'https://example.invalid/license',
        checkedAt: '2026-12-01',
        updatedAt: '2026-12-01T08:00:00.000Z',
        timeZone: 'Europe/Madrid' as const,
        archiveSha256: null,
        schedulesAreRealtime: false as const,
      },
      services: [
        {
          id: 'DAILY',
          startDate: '20260101',
          endDate: '20271231',
          weekdays: [true, true, true, true, true, true, true] as const,
        },
      ],
      serviceExceptions: [],
    };
    const now = new Date('2026-12-14T09:00:00.000Z'); // 10:00 Europe/Madrid

    // 1. Crowding stops push tier2DestStop past rank 14 -> Tier-2 fallback must still find it
    const crowdedDataset = parseTransitDataset({
      ...baseDataset,
      stops: [originStop, ...crowdingStops, tier2DestStop],
      lines: [
        {
          id: 'unlinked-line',
          reference: 'X',
          name: 'Solo destino',
          url: '',
          color: '#111111',
          textColor: '#FFFFFF',
          stopIds: crowdingStops.slice(0, 2).map((s) => s.id),
          patterns: [
            {
              id: 'x-1',
              directionId: '0',
              headsign: 'Ninguna',
              stopIds: crowdingStops.slice(0, 2).map((s) => s.id),
              shapeDistances: [null, null],
              shapes: [],
              trips: [
                {
                  serviceId: 'DAILY',
                  arrivals: [36600, 36900],
                  departures: [36600, 36900],
                },
              ],
            },
          ],
        },
        {
          id: 'forward-tier2',
          reference: '82',
          name: 'Hacia ETSAM',
          url: '',
          color: '#0178BC',
          textColor: '#FFFFFF',
          stopIds: [originStop.id, tier2DestStop.id],
          patterns: [
            {
              id: '82-1',
              directionId: '0',
              headsign: 'Moncloa',
              stopIds: [originStop.id, tier2DestStop.id],
              shapeDistances: [0, 1200],
              shapes: [],
              trips: [
                {
                  serviceId: 'DAILY',
                  arrivals: [36420, 36780],
                  departures: [36420, 36780],
                },
              ],
            },
          ],
        },
      ],
    });

    const fallbackRoute = calculateTransitRoute(
      originCoord,
      destCoord,
      now,
      crowdedDataset,
    );
    expect(fallbackRoute?.destinationStop.id).toBe(tier2DestStop.id);

    // 2. When a valid Tier-1 route exists, it takes priority over an earlier Tier-2 route
    const mixedTierDataset = parseTransitDataset({
      ...baseDataset,
      stops: [originStop, tier1DestStop, ...crowdingStops, tier2DestStop],
      lines: [
        ...crowdedDataset.lines,
        {
          id: 'tier1-line',
          reference: 'U',
          name: 'Directo cerca',
          url: '',
          color: '#0178BC',
          textColor: '#FFFFFF',
          stopIds: [originStop.id, tier1DestStop.id],
          patterns: [
            {
              id: 'u-1',
              directionId: '0',
              headsign: 'Bellas Artes',
              stopIds: [originStop.id, tier1DestStop.id],
              shapeDistances: [0, 1400],
              shapes: [],
              trips: [
                {
                  serviceId: 'DAILY',
                  arrivals: [36600, 37020],
                  departures: [36600, 37020],
                },
              ],
            },
          ],
        },
      ],
    });

    const preferredTier1Route = calculateTransitRoute(
      originCoord,
      destCoord,
      now,
      mixedTierDataset,
    );
    expect(preferredTier1Route?.lineReference).toBe('U');
    expect(preferredTier1Route?.destinationStop.id).toBe(tier1DestStop.id);

    // 3. Backwards rides (alighting farther from destination than boarding) are rejected
    const midSouthStop = makeStop('stop-mid-south', 40.44352, -3.72697);
    const backwardsOnlyDataset = parseTransitDataset({
      ...baseDataset,
      stops: [midSouthStop, backwardsDestStop],
      lines: [
        {
          id: 'backwards-line',
          reference: 'B1',
          name: 'Sentido contrario',
          url: '',
          color: '#0178BC',
          textColor: '#FFFFFF',
          stopIds: [midSouthStop.id, backwardsDestStop.id],
          patterns: [
            {
              id: 'b1-1',
              directionId: '0',
              headsign: 'Norte',
              stopIds: [midSouthStop.id, backwardsDestStop.id],
              shapeDistances: [0, 250],
              shapes: [],
              trips: [
                {
                  serviceId: 'DAILY',
                  arrivals: [36900, 36960],
                  departures: [36900, 36960],
                },
              ],
            },
          ],
        },
      ],
    });

    expect(
      calculateTransitRoute(originCoord, destCoord, now, backwardsOnlyDataset),
    ).toBeNull();
  });

  it('parses API transit datasets with nullable dates, calendar exceptions, manual provenance and empty states', () => {
    const emptyApiDataset = parseTransitDataset({
      source: {
        name: 'EMT Madrid',
        datasetUrl: 'https://datos.emtmadrid.es/es/dataset/gtfs-de-emtmadrid',
        license: 'Open Data Commons Attribution License',
        licenseUrl: 'https://opendatacommons.org/licenses/by/1-0/',
        checkedAt: null,
        updatedAt: null,
        lastImportedAt: null,
        declaredServiceStart: null,
        declaredServiceEnd: null,
        validityState: 'unknown',
        timeZone: 'Europe/Madrid',
        archiveSha256: null,
        schedulesAreRealtime: false,
      },
      services: [],
      serviceExceptions: [],
      lines: [],
      stops: [],
    });

    expect(emptyApiDataset.lines).toEqual([]);
    expect(emptyApiDataset.stops).toEqual([]);
    expect(formatTransitServicePeriod(emptyApiDataset.source)).toBe('No declarado');
    expect(
      effectiveTransitValidityState(
        emptyApiDataset,
        new Date('2026-12-02T10:00:00.000Z'),
      ),
    ).toBe('unknown');

    const manualDataset = parseTransitDataset({
      source: {
        ...emptyApiDataset.source,
        checkedAt: '2026-12-02T12:00:00.000Z',
        updatedAt: '2026-11-25T04:01:25.000Z',
        lastImportedAt: '2026-12-01T09:00:00.000Z',
        declaredServiceStart: '2026-11-01',
        declaredServiceEnd: '2026-11-30',
        validityState: 'outdated',
      },
      services: [],
      serviceExceptions: [{ serviceId: 'EXC-ONLY', date: '20261202', active: true }],
      stops: [
        {
          id: 'manual-stop-1',
          sourceKind: 'manual',
          name: 'Lanzadera Norte',
          reference: 'M-01',
          coordinates: { latitude: 40.4453, longitude: -3.7263 },
          url: '',
          manualQualityStatus: 'provisional',
        },
        {
          id: 'gtfs-stop-2',
          sourceKind: 'gtfs_emt',
          name: 'Facultad de Medicina',
          reference: '1687',
          coordinates: { latitude: 40.444, longitude: -3.7242 },
          url: '',
          manualQualityStatus: null,
        },
      ],
      lines: [
        {
          id: 'manual-line-1',
          sourceKind: 'manual',
          reference: 'M1',
          name: 'Lanzadera Farmacia - Medicina',
          url: '',
          color: '#D52B1E',
          textColor: '#FFFFFF',
          manualQualityStatus: 'provisional',
          stopIds: ['manual-stop-1', 'gtfs-stop-2'],
          patterns: [
            {
              id: 'm1-p1',
              directionId: '0',
              headsign: 'Medicina',
              stopIds: ['manual-stop-1', 'gtfs-stop-2'],
              shapeDistances: [null, null],
              shapes: [],
              trips: [
                {
                  serviceId: 'EXC-ONLY',
                  arrivals: [32400, 32700],
                  departures: [32400, 32700],
                },
              ],
            },
          ],
        },
      ],
    });

    const refNow = new Date('2026-12-02T07:50:00.000Z'); // 08:50 Europe/Madrid
    expect(effectiveTransitValidityState(manualDataset, refNow)).toBe('outdated');
    expect(transitRecordProvenanceLabel(manualDataset.lines[0]!, manualDataset)).toBe(
      'Registro manual · Provisional',
    );

    const manualPlace = transitStopAsPlace(
      manualDataset.stops[0]!,
      manualDataset,
      refNow,
    );
    const gtfsPlace = transitStopAsPlace(
      manualDataset.stops[1]!,
      manualDataset,
      refNow,
    );
    expect(manualPlace.isOutdated).toBe(false);
    expect(manualPlace.source.name).toBe('Registro manual UniMovil (Provisional)');
    expect(gtfsPlace.isOutdated).toBe(true);

    const route = calculateTransitRoute(
      manualDataset.stops[0]!.coordinates,
      manualDataset.stops[1]!.coordinates,
      refNow,
      manualDataset,
    );
    expect(route).not.toBeNull();
    expect(route?.lineSourceKind).toBe('manual');
    expect(route?.lineManualQualityStatus).toBe('provisional');
    expect(route?.feedValidityState).toBe('outdated');

    const afterCalendarExpiry = new Date('2028-01-10T09:00:00.000Z');
    expect(effectiveTransitValidityState(CAMPUS_TRANSIT, afterCalendarExpiry)).toBe(
      'outdated',
    );
    expect(
      upcomingDeparturesForStop('4514', afterCalendarExpiry, CAMPUS_TRANSIT),
    ).toEqual([]);
  });
});
