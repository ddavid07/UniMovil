import type { PublicNotice } from '@unimovil/contracts';
import {
  fetchPublicNotices,
  formatNoticeValidity,
  prepareActiveNotices,
} from './notices-client';

const mockNow = new Date('2026-11-29T12:00:00.000Z');

function createSampleNotice(overrides: Partial<PublicNotice> = {}): PublicNotice {
  return {
    publicId: 'notice-default',
    title: 'Aviso por defecto',
    summary: 'Resumen de prueba',
    body: 'Cuerpo completo de prueba',
    category: 'general',
    priority: 'medium',
    affectedZone: 'Campus Central',
    startsAt: '2026-11-29T08:00:00.000Z',
    expiresAt: '2026-11-29T20:00:00.000Z',
    updatedAt: '2026-11-29T09:00:00.000Z',
    sourceName: 'Conserjería UCM',
    isRestriction: false,
    affectsRouting: false,
    ...overrides,
  };
}

describe('notices-client domain', () => {
  describe('prepareActiveNotices', () => {
    it('filters out expired notices and future notices, keeping active ones', () => {
      const activeNotice = createSampleNotice({
        publicId: 'active-1',
        startsAt: '2026-11-29T10:00:00.000Z',
        expiresAt: '2026-11-29T14:00:00.000Z',
      });
      const expiredNotice = createSampleNotice({
        publicId: 'expired-1',
        startsAt: '2026-11-28T10:00:00.000Z',
        expiresAt: '2026-11-29T11:59:59.000Z',
      });
      const futureNotice = createSampleNotice({
        publicId: 'future-1',
        startsAt: '2026-11-29T13:00:00.000Z',
        expiresAt: '2026-11-29T15:00:00.000Z',
      });
      const indefiniteNotice = createSampleNotice({
        publicId: 'indefinite-1',
        startsAt: '2026-11-29T09:00:00.000Z',
        expiresAt: null,
      });

      const result = prepareActiveNotices(
        [activeNotice, expiredNotice, futureNotice, indefiniteNotice],
        undefined,
        mockNow,
      );

      expect(result.map((n) => n.publicId)).toEqual(
        expect.arrayContaining(['active-1', 'indefinite-1']),
      );
      expect(result.map((n) => n.publicId)).not.toContain('expired-1');
      expect(result.map((n) => n.publicId)).not.toContain('future-1');
    });

    it('filters active notices by category', () => {
      const closureNotice = createSampleNotice({
        publicId: 'c1',
        category: 'closure',
      });
      const eventNotice = createSampleNotice({
        publicId: 'e1',
        category: 'event',
      });

      const result = prepareActiveNotices(
        [closureNotice, eventNotice],
        'closure',
        mockNow,
      );

      expect(result.map((n) => n.publicId)).toEqual(['c1']);
    });

    it('sorts active notices by priority (high > medium > low) and updatedAt descending', () => {
      const lowRecent = createSampleNotice({
        publicId: 'low-recent',
        priority: 'low',
        updatedAt: '2026-11-29T11:00:00.000Z',
      });
      const mediumOlder = createSampleNotice({
        publicId: 'med-older',
        priority: 'medium',
        updatedAt: '2026-11-29T08:00:00.000Z',
      });
      const mediumNewer = createSampleNotice({
        publicId: 'med-newer',
        priority: 'medium',
        updatedAt: '2026-11-29T10:00:00.000Z',
      });
      const highNotice = createSampleNotice({
        publicId: 'high-1',
        priority: 'high',
        updatedAt: '2026-11-29T07:00:00.000Z',
      });

      const result = prepareActiveNotices(
        [lowRecent, mediumOlder, highNotice, mediumNewer],
        undefined,
        mockNow,
      );

      expect(result.map((n) => n.publicId)).toEqual([
        'high-1',
        'med-newer',
        'med-older',
        'low-recent',
      ]);
    });
  });

  describe('formatNoticeValidity', () => {
    it('formats closed validity window with start and end dates', () => {
      const formatted = formatNoticeValidity(
        '2026-11-29T08:00:00.000Z',
        '2026-11-29T20:00:00.000Z',
      );
      expect(formatted).toMatch(/^Del\s.+\sal\s.+/);
    });

    it('formats open validity window indicating no end date defined', () => {
      const formatted = formatNoticeValidity('2026-11-29T08:00:00.000Z', null);
      expect(formatted).toMatch(/^Desde\s.+· Sin fecha de fin definida$/);
    });
  });

  describe('fetchPublicNotices', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('returns empty list when apiBaseUrl is not configured', async () => {
      const result = await fetchPublicNotices(undefined);
      expect(result.notices).toEqual([]);
      expect(typeof result.fetchedAt).toBe('string');
    });

    it('fetches and returns prepared active notices from API endpoint', async () => {
      const nowMs = Date.now();
      const mockItems: PublicNotice[] = [
        createSampleNotice({
          publicId: 'active-api',
          priority: 'high',
          startsAt: new Date(nowMs - 60 * 60 * 1000).toISOString(),
          expiresAt: new Date(nowMs + 60 * 60 * 1000).toISOString(),
        }),
      ];

      jest.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ items: mockItems }),
      } as unknown as Response);

      const result = await fetchPublicNotices('http://localhost:3000');
      expect(globalThis.fetch).toHaveBeenCalledWith('http://localhost:3000/notices', {
        headers: { Accept: 'application/json' },
        signal: undefined,
      });
      expect(result.notices.length).toBe(1);
      expect(result.notices[0]?.publicId).toBe('active-api');
    });

    it('throws error when API response is not ok', async () => {
      jest.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 500,
      } as unknown as Response);

      await expect(fetchPublicNotices('http://localhost:3000')).rejects.toMatchObject({
        status: 500,
      });
    });
  });
});
