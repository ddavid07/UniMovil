import { Platform, Share } from 'react-native';
import {
  buildPublicPlaceShareUrl,
  buildPublicRouteShareUrl,
  parsePublicShareParams,
  type MobilityMode,
  type RouteEndpoint,
  type SharedLinkTarget,
} from '@unimovil/contracts';
import type { Place } from './places';
import { transitStopAsPlace, type TransitDataset } from './transit';

const DEFAULT_SHARE_ORIGIN = 'unimovil://';

export function resolvePublicShareOrigin(): string {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location?.origin
  ) {
    return window.location.origin;
  }
  return DEFAULT_SHARE_ORIGIN;
}

export function createPlaceShareLink(placeId: string): string {
  return buildPublicPlaceShareUrl(resolvePublicShareOrigin(), placeId);
}

export function createRouteShareLink(input: {
  origin: RouteEndpoint;
  destination: RouteEndpoint;
  mode: MobilityMode;
}): string {
  return buildPublicRouteShareUrl(resolvePublicShareOrigin(), input);
}

export function parseCampusShareParams(
  params: Record<string, string | string[] | undefined>,
): SharedLinkTarget {
  return parsePublicShareParams(params);
}

export function endpointFromPlace(place: Place): RouteEndpoint {
  const isTransitStop = place.id.startsWith('emt-stop-');
  return {
    kind: isTransitStop ? 'stop' : 'place',
    ref: isTransitStop ? place.id.slice('emt-stop-'.length) : place.id,
    label: place.name,
    coordinates: place.coordinates,
  };
}

export type ResolvedShareEndpoint =
  | { status: 'resolved'; placeId: string }
  | {
      status: 'coordinates';
      coordinates: { latitude: number; longitude: number };
      label: string;
    }
  | { status: 'unavailable' };

/** Resolves a shared endpoint against the active catalog and transit dataset. */
export function resolveSharedEndpoint(
  endpoint: RouteEndpoint,
  places: readonly Place[],
  transitDataset: TransitDataset,
  now: Date = new Date(),
): ResolvedShareEndpoint {
  if (endpoint.kind === 'place' && endpoint.ref) {
    const place = places.find((item) => item.id === endpoint.ref);
    return place
      ? { status: 'resolved', placeId: place.id }
      : { status: 'unavailable' };
  }

  if (endpoint.kind === 'stop' && endpoint.ref) {
    const rawId = endpoint.ref.startsWith('emt-stop-')
      ? endpoint.ref.slice('emt-stop-'.length)
      : endpoint.ref;
    const stop = transitDataset.stops.find((item) => item.id === rawId);
    if (!stop) return { status: 'unavailable' };
    return {
      status: 'resolved',
      placeId: transitStopAsPlace(stop, transitDataset, now).id,
    };
  }

  if (endpoint.kind === 'coordinates' && endpoint.coordinates) {
    return {
      status: 'coordinates',
      coordinates: endpoint.coordinates,
      label: endpoint.label,
    };
  }

  return { status: 'unavailable' };
}

export interface ShareOutcome {
  url: string;
  copied: boolean;
}

/** Shares a public link via native share sheet or web share/clipboard with safe fallback. */
export async function sharePublicLink(
  title: string,
  url: string,
): Promise<ShareOutcome> {
  if (Platform.OS !== 'web') {
    await Share.share({ title, message: `${title}: ${url}`, url });
    return { url, copied: false };
  }

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(url);
      return { url, copied: true };
    } catch {
      return { url, copied: false };
    }
  }

  return { url, copied: false };
}
