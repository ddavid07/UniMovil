import { isNoticeActive, type PublicNotice } from '@unimovil/contracts';
import type { Place, PlaceCoordinates } from '../../campus/domain/places';

export interface LocatedNotice {
  notice: PublicNotice;
  coordinates: PlaceCoordinates;
}

export function resolveNoticeCoordinates(
  notice: PublicNotice,
  places: readonly Place[],
): PlaceCoordinates | null {
  if (notice.coordinates) return notice.coordinates;
  if (!notice.placeId) return null;
  return places.find((place) => place.id === notice.placeId)?.coordinates ?? null;
}

export function locateActiveNotices(
  notices: readonly PublicNotice[],
  places: readonly Place[],
  now: Date = new Date(),
): LocatedNotice[] {
  return notices.flatMap((notice) => {
    if (!isNoticeActive(notice, now)) return [];
    const coordinates = resolveNoticeCoordinates(notice, places);
    return coordinates ? [{ notice, coordinates }] : [];
  });
}
