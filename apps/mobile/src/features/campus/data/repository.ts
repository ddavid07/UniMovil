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
  list(): Promise<readonly Place[]>;
  categories?(): Promise<readonly CatalogCategory[]>;
  accessibility?(): Promise<readonly PublicAccessibilityResource[]>;
  transit?(): Promise<TransitDataset>;
}

async function listPublished<T>(collection: string): Promise<T[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/${collection}`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Catálogo no disponible');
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
    if (!response.ok) throw new Error('Transporte público no disponible');
    return parseTransitDataset(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}

export const catalogRepository = {
  async list() {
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
    } catch {
      return parsePlaces(catalog);
    }
  },
  async categories() {
    try {
      return (await listPublished<PublicCatalogCategory>('categories')).sort(
        (a, b) => a.displayOrder - b.displayOrder,
      );
    } catch {
      return defaultCategories;
    }
  },
  async accessibility() {
    try {
      return await listPublished<PublicAccessibilityResource>('accessibility');
    } catch {
      return [];
    }
  },
  async transit() {
    try {
      return await fetchPublicTransitDataset();
    } catch {
      return CAMPUS_TRANSIT;
    }
  },
} satisfies PlacesRepository;
