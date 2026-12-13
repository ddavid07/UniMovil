import {
  calculateWalkingRoute,
  formatRouteDistance,
  formatRouteDuration,
  parseRoutingNetwork,
  type RoutingNetwork,
} from './routing';

const network: RoutingNetwork = {
  source: {
    source: 'OpenStreetMap contributors',
    url: 'https://api.openstreetmap.org/api/0.6/map',
    license: 'ODbL-1.0',
    checkedAt: '2026-11-25',
    campusBoundarySource: 'https://www.openstreetmap.org/way/30648317',
  },
  nodes: [
    { id: 'a', latitude: 40, longitude: -3 },
    { id: 'b', latitude: 40, longitude: -2.999 },
    { id: 'c', latitude: 40.001, longitude: -2.999 },
    { id: 'd', latitude: 40.001, longitude: -3 },
  ],
  ways: [
    {
      id: 'way-ab',
      version: '1',
      updatedAt: '2026-11-25T00:00:00Z',
      properties: { highway: 'footway', name: 'Camino de prueba' },
      nodes: ['a', 'b'],
    },
    {
      id: 'way-bc',
      version: '1',
      updatedAt: '2026-11-25T00:00:00Z',
      properties: { highway: 'footway', name: 'Camino de prueba' },
      nodes: ['b', 'c'],
    },
    {
      id: 'way-ad',
      version: '1',
      updatedAt: '2026-11-25T00:00:00Z',
      properties: { highway: 'footway', name: 'Camino alternativo' },
      nodes: ['a', 'd'],
    },
  ],
};

describe('walking route domain', () => {
  it('finds a connected route and creates ordered instructions', () => {
    const result = calculateWalkingRoute(network.nodes[0]!, network.nodes[2]!, network);

    expect(result.status).toBe('found');
    if (result.status !== 'found') return;

    expect(
      result.route.coordinates.map(({ latitude, longitude }) => ({
        latitude,
        longitude,
      })),
    ).toEqual(
      [network.nodes[0]!, network.nodes[1]!, network.nodes[2]!].map(
        ({ latitude, longitude }) => ({ latitude, longitude }),
      ),
    );
    expect(result.route.distanceMeters).toBeGreaterThan(190);
    expect(result.route.durationMinutes).toBeGreaterThan(0);
    expect(result.route.steps[0]?.instruction).toContain('Camino de prueba');
  });

  it('reports a destination with no connected mapped path', () => {
    const result = calculateWalkingRoute(network.nodes[0]!, network.nodes[3]!, {
      ...network,
      ways: network.ways.slice(0, 2),
    });

    expect(result).toEqual({ status: 'no-connection' });
  });

  it('prefers a connected node within snap distance over a slightly closer orphan node', () => {
    const withCloseOrphan: RoutingNetwork = {
      ...network,
      nodes: [
        ...network.nodes,
        { id: 'orphan', latitude: 40.00103, longitude: -2.999 },
      ],
    };

    const result = calculateWalkingRoute(
      network.nodes[0]!,
      { latitude: 40.00102, longitude: -2.999 },
      withCloseOrphan,
    );

    expect(result.status).toBe('found');
  });

  it('skips a steps-only node within snap distance when avoidStairs is enabled', () => {
    const withStairsNode: RoutingNetwork = {
      ...network,
      nodes: [
        ...network.nodes,
        { id: 'stairs-top', latitude: 40.00102, longitude: -2.99905 },
        { id: 'stairs-bottom', latitude: 40.00103, longitude: -2.99906 },
      ],
      ways: [
        ...network.ways,
        {
          id: 'way-steps',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'steps', name: 'Escaleras aisladas' },
          nodes: ['stairs-top', 'stairs-bottom'],
        },
      ],
    };

    const result = calculateWalkingRoute(
      network.nodes[0]!,
      { latitude: 40.00102, longitude: -2.99905 },
      withStairsNode,
      undefined,
      { avoidStairs: true },
    );

    expect(result.status).toBe('found');
  });

  it('rejects coordinates too far from the mapped network', () => {
    const result = calculateWalkingRoute(
      { latitude: 41, longitude: -3 },
      network.nodes[1]!,
      network,
    );

    expect(result).toEqual({ status: 'outside-network' });
  });

  it('rejects malformed network metadata and filters restricted ways', () => {
    expect(() => parseRoutingNetwork({})).toThrow('no tiene una fuente válida');

    const parsed = parseRoutingNetwork({
      ...network,
      ways: [
        ...network.ways,
        {
          id: 'private-way',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'service', access: 'private' },
          nodes: ['a', 'b'],
        },
      ],
    });

    expect(parsed.ways.some((way) => way.id === 'private-way')).toBe(false);
  });

  it('avoids fake curve turns and micro crosswalk jogs while preserving stairs and real turns', () => {
    // Winding unnamed curve (45 deg bend with degree <= 2) + highway subtype change should stay 1 step
    const windingNetwork: RoutingNetwork = {
      ...network,
      nodes: [
        { id: 'n0', latitude: 40, longitude: -3 },
        { id: 'n1', latitude: 40.0004, longitude: -3 }, // ~44m north
        { id: 'n2', latitude: 40.0007, longitude: -2.9996 }, // ~45 deg NE curve (~47m)
      ],
      ways: [
        {
          id: 'curve-1',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'footway' },
          nodes: ['n0', 'n1'],
        },
        {
          id: 'curve-2',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'path' },
          nodes: ['n1', 'n2'],
        },
      ],
    };
    const curveRoute = calculateWalkingRoute(
      windingNetwork.nodes[0]!,
      windingNetwork.nodes[2]!,
      windingNetwork,
    );
    expect(curveRoute.status).toBe('found');
    if (curveRoute.status === 'found') {
      expect(curveRoute.route.steps).toHaveLength(1);
      expect(curveRoute.route.steps[0]?.instruction).toBe(
        'Dirígete por el camino peatonal.',
      );
      expect(curveRoute.route.steps[0]?.coordinates).toHaveLength(3);
    }

    // Real fork (degree > 2) turns right onto named way, skips tiny 5m curb jog, and preserves stairs
    const junctionNetwork: RoutingNetwork = {
      ...network,
      nodes: [
        { id: 's0', latitude: 40, longitude: -3 },
        { id: 's1', latitude: 40.0005, longitude: -3 }, // 55m north (3-way junction)
        { id: 's_branch', latitude: 40.001, longitude: -3 }, // continues north
        { id: 's2', latitude: 40.0005, longitude: -2.99995 }, // 4m east micro-curb
        { id: 's3', latitude: 40.00054, longitude: -2.99995 }, // 4m north jog
        { id: 's4', latitude: 40.00054, longitude: -2.9992 }, // 64m east along Calle Campus
        { id: 's5', latitude: 40.00064, longitude: -2.9992 }, // 11m stairs
      ],
      ways: [
        {
          id: 'main-path',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'footway' },
          nodes: ['s0', 's1', 's_branch'],
        },
        {
          id: 'curb-1',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'footway' },
          nodes: ['s1', 's2', 's3'],
        },
        {
          id: 'calle-campus',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'pedestrian', name: 'Calle Campus' },
          nodes: ['s3', 's4'],
        },
        {
          id: 'stairs-way',
          version: '1',
          updatedAt: '2026-11-25T00:00:00Z',
          properties: { highway: 'steps' },
          nodes: ['s4', 's5'],
        },
      ],
    };
    const complexRoute = calculateWalkingRoute(
      junctionNetwork.nodes[0]!,
      junctionNetwork.nodes[6]!,
      junctionNetwork,
    );
    expect(complexRoute.status).toBe('found');
    if (complexRoute.status === 'found') {
      const instructions = complexRoute.route.steps.map((s) => s.instruction);
      expect(instructions).toEqual([
        'Dirígete por el camino peatonal.',
        'Gira a la derecha por Calle Campus.',
        'Continúa por las escaleras.',
      ]);
      const sumStepDistance = complexRoute.route.steps.reduce(
        (acc, step) => acc + step.distanceMeters,
        0,
      );
      expect(sumStepDistance).toBeCloseTo(complexRoute.route.distanceMeters, 6);
    }
  });

  it('formats walking distance and estimated duration', () => {
    expect(formatRouteDistance(845)).toBe('845 m');
    expect(formatRouteDistance(1500)).toBe('1,5 km');
    expect(formatRouteDuration(58)).toBe('58 min');
    expect(formatRouteDuration(65)).toBe('1 h 5 min');
    expect(formatRouteDuration(120)).toBe('2 h');
  });
});
