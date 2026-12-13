import { HttpFailure } from '../../../shared/errors';
import type {
  PublicCatalogPlace,
  PublicCatalogCategory,
  PublicAccessibilityResource,
} from '@unimovil/contracts';
import { API_BASE_URL } from '../../account/api-config';
import catalog from './campus-places.json';
import {
  defaultCategories,
  parsePlaces,
  type CatalogCategory,
  type Place,
} from '../domain/places';
import {
  CAMPUS_TRANSIT,
  parseTransitDataset,
  type TransitDataset,
} from '../domain/transit';

export interface PlacesRepository {
  list(onFallback?: (cause: unknown) => void): Promise<readonly Place[]>;
  categories?(
    onFallback?: (cause: unknown) => void,
  ): Promise<readonly CatalogCategory[]>;
  accessibility?(
    onFallback?: (cause: unknown) => void,
  ): Promise<readonly PublicAccessibilityResource[]>;
  transit?(onFallback?: (cause: unknown) => void): Promise<TransitDataset>;
}

async function listPublished<T>(collection: string): Promise<T[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/${collection}`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new HttpFailure(response.status);
    const { items } = await response.json();
    if (!Array.isArray(items)) throw new Error('Respuesta de catálogo inválida');
    return items.filter(
      (item) => item && (!('status' in item) || item.status === 'published'),
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchPublicTransitDataset(): Promise<TransitDataset> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${API_BASE_URL}/transit/dataset`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new HttpFailure(response.status);
    return parseTransitDataset(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}

export const catalogRepository = {
  async list(onFallback?: (cause: unknown) => void) {
    try {
      const items = await listPublished<PublicCatalogPlace>('places');
      return items.map((p): Place => ({
        id: p.publicId,
        name: p.name,
        category: p.categoryCode,
        categoryName: p.categoryName,
        aliases: p.aliases,
        coordinates: p.coordinates,
        isOutdated: p.isOutdated,
        source: {
          name: p.sourceName,
          url: p.sourceReference ?? '',
          license: p.sourceLicense ?? '',
          checkedAt: p.checkedAt,
        },
      }));
    } catch (cause) {
      onFallback?.(cause);
      return parsePlaces(catalog);
    }
  },
  async categories(onFallback?: (cause: unknown) => void) {
    try {
      return (await listPublished<PublicCatalogCategory>('categories')).sort(
        (a, b) => a.displayOrder - b.displayOrder,
      );
    } catch (cause) {
      onFallback?.(cause);
      return defaultCategories;
    }
  },
  async accessibility(onFallback?: (cause: unknown) => void) {
    try {
      return await listPublished<PublicAccessibilityResource>('accessibility');
    } catch (cause) {
      onFallback?.(cause);
      return [];
    }
  },
  async transit(onFallback?: (cause: unknown) => void) {
    try {
      return await fetchPublicTransitDataset();
    } catch (cause) {
      onFallback?.(cause);
      return CAMPUS_TRANSIT;
    }
  },
} satisfies PlacesRepository;
