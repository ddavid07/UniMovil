import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPublicRouteShareUrl, parsePublicShareParams } from '@unimovil/contracts';

const route = {
  v: '1',
  share: 'route',
  mode: 'walking',
  ok: 'coordinates',
  ol: 'Origen',
  olat: '40.4495',
  olon: '-3.727',
  dk: 'stop',
  dr: 'emt-101',
  dl: 'Parada',
};
const place = { v: '1', share: 'place', placeId: 'facultad' };

describe('Public share link boundaries (HU-017, HU-066)', () => {
  it('rejects unknown and empty versions for both link types', () => {
    for (const link of [place, route]) {
      for (const v of ['2', '0', '']) {
        assert.equal(parsePublicShareParams({ ...link, v }).kind, 'invalid');
      }
    }
  });

  it('discards private query fields on both input surfaces and when sharing again', () => {
    const extra = {
      token: 'fixture-only',
      email: 'fixture@example.invalid',
      userId: 'other',
      session: 'sample',
      history: 'previous',
    };
    for (const link of [route, place]) {
      const expected = parsePublicShareParams(link);
      assert.equal(expected.kind, link.share);
      const params = new URLSearchParams({ ...link, ...extra });
      assert.deepEqual(parsePublicShareParams(params), expected);
      assert.deepEqual(parsePublicShareParams(Object.fromEntries(params)), expected);
      if (expected.kind === 'route') {
        const url = new URL(
          buildPublicRouteShareUrl('https://campus.invalid', expected),
        );
        assert.deepEqual(
          [...url.searchParams.keys()].sort(),
          Object.keys(route).sort(),
        );
      }
    }
  });

  it('rejects invalid endpoints and place identifiers', () => {
    for (const change of [
      { olat: '40.40' },
      { olon: '-3.80' },
      { olat: 'invalid' },
      { ol: ' ' },
      { dl: 'a'.repeat(121) },
      { dr: 'a'.repeat(161) },
      { dr: ' ' },
    ]) {
      assert.equal(parsePublicShareParams({ ...route, ...change }).kind, 'invalid');
    }
    for (const placeId of [' ', 'a'.repeat(161)]) {
      assert.equal(parsePublicShareParams({ ...place, placeId }).kind, 'invalid');
    }
  });
});
