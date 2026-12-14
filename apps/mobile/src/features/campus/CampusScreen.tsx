import {
  StateBanner,
  classifyFailure,
  HttpFailure,
  type Failure,
} from '../../shared/errors';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Alert,
  ActivityIndicator,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { catalogRepository } from './data/repository';
import type { PlacesRepository } from './data/repository';
import {
  placeCategoryName,
  createSearchIndex,
  filterPlacesByCategories,
  normalizeSearchText,
  PLACE_CATEGORIES,
  defaultCategories,
  searchPlaces,
  type Place,
  type CatalogCategory,
  type PlaceCategory,
  type PlaceCoordinates,
  togglePlaceCategory,
} from './domain/places';
import {
  requestCurrentLocation,
  type LocationGateway,
  type LocationResult,
} from './domain/location';
import { CampusMap } from './map/CampusMap';
import { MapAttribution } from './components/MapAttribution';
import { PlaceCategoryFilters } from './components/PlaceCategoryFilters';
import { PlaceResults } from './components/PlaceResults';
import { PlaceSearch } from './components/PlaceSearch';
import { expoLocationGateway } from './data/expo-location-gateway';
import { colors } from '../../shared/theme';
import UcmLogo from '../../../assets/ucm-logo.jpg';
import { RoutePlanner } from './components/RoutePlanner';
import { NearbyPlaces } from './components/NearbyPlaces';
import { TransitPanel } from './components/TransitPanel';
import { MobilityResourcesPanel } from './components/MobilityResourcesPanel';
import {
  CAMPUS_TRANSIT,
  effectiveTransitValidityState,
  formatTransitTimestampDate,
  linesServingStop,
  transitRecordProvenanceLabel,
  transitStopAsPlace,
  type TransitDataset,
  type TransitLine,
  type TransitRoute,
  type TransitStop,
} from './domain/transit';
import type { RouteResult } from './domain/routing';
import type {
  PublicAccessibilityResource,
  PublicIncident,
  PublicNotice,
  RouteEndpoint,
} from '@unimovil/contracts';
import { API_BASE_URL } from '../account/api-config';
import { locateActiveNotices } from '../notices/domain/notice-location';
import { useActiveReferenceClock } from '../notices/useActiveReferenceClock';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import {
  createPlaceShareLink,
  parseCampusShareParams,
  resolveSharedEndpoint,
  sharePublicLink,
} from './domain/share';

function transitStopForPlaceId(
  placeId: string | null,
  dataset: TransitDataset,
): TransitStop | undefined {
  if (!placeId) return undefined;
  const stopId = placeId.startsWith('emt-stop-')
    ? placeId.slice('emt-stop-'.length)
    : placeId;
  return dataset.stops.find((stop) => stop.id === stopId);
}

function servingTransitLine(
  stop: TransitStop,
  preferredLineId: string | null,
  dataset: TransitDataset,
): TransitLine | undefined {
  const lines = linesServingStop(stop, dataset.lines);
  return lines.find((line) => line.id === preferredLineId) ?? lines[0];
}

interface CampusScreenProps {
  repository?: PlacesRepository;
  locationGateway?: LocationGateway;
}

export function CampusScreen({
  repository = catalogRepository,
  locationGateway = expoLocationGateway,
}: CampusScreenProps) {
  const { width: viewportWidth } = useWindowDimensions();
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    setHasMounted(true);
  }, []);
  const isWide = hasMounted && viewportWidth >= 900;
  const { t, recordHistory } = usePreferences();
  const rawParams =
    useLocalSearchParams<Record<string, string | string[] | undefined>>();
  const noticeId = Array.isArray(rawParams.noticeId)
    ? rawParams.noticeId[0]
    : rawParams.noticeId;
  const repeatQueryParam = Array.isArray(rawParams.query)
    ? rawParams.query[0]
    : rawParams.query;
  const [places, setPlaces] = useState<readonly Place[]>([]);
  const [publicIncidents, setPublicIncidents] = useState<readonly PublicIncident[]>([]);
  const [publicNotices, setPublicNotices] = useState<readonly PublicNotice[]>([]);
  const [fallback, setFallback] = useState<Failure | null>(null);
  const [feedFailure, setFeedFailure] = useState<Failure | null>(null);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [categories, setCategories] =
    useState<readonly CatalogCategory[]>(defaultCategories);
  const [accessibility, setAccessibility] = useState<
    readonly PublicAccessibilityResource[]
  >([]);
  const [transitDataset, setTransitDataset] = useState<TransitDataset>(CAMPUS_TRANSIT);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedPlace = places.find((place) => place.id === selectedId);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeCategories, setActiveCategories] = useState<ReadonlySet<PlaceCategory>>(
    () => new Set(PLACE_CATEGORIES),
  );
  const [categoryAnnouncement, setCategoryAnnouncement] = useState('');
  const [currentLocation, setCurrentLocation] = useState<PlaceCoordinates | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    'idle' | 'loading' | LocationResult['status']
  >('idle');
  const [locationCanAskAgain, setLocationCanAskAgain] = useState(true);
  const [locationCenterRequest, setLocationCenterRequest] = useState(0);
  const [locationDisclosureOpen, setLocationDisclosureOpen] = useState(false);
  const [routeOriginId, setRouteOriginId] = useState<string | null>(null);
  const [routeDestinationId, setRouteDestinationId] = useState<string | null>(null);
  const [originUsesCurrentLocation, setOriginUsesCurrentLocation] = useState(false);
  const [mapSelectionTarget, setMapSelectionTarget] = useState<
    'origin' | 'destination' | null
  >(null);
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [activeTransitRoute, setActiveTransitRoute] = useState<TransitRoute | null>(
    null,
  );
  const [selectedStepIndex, setSelectedStepIndex] = useState<number | null>(null);
  const [routeExpandRequest, setRouteExpandRequest] = useState(0);
  const [selectedTransitLineId, setSelectedTransitLineId] = useState<string | null>(
    null,
  );
  const [selectedTransitStopId, setSelectedTransitStopId] = useState<string | null>(
    null,
  );
  const [sharedOriginEndpoint, setSharedOriginEndpoint] =
    useState<RouteEndpoint | null>(null);
  const [sharedDestinationEndpoint, setSharedDestinationEndpoint] =
    useState<RouteEndpoint | null>(null);
  const [sharedRouteMode, setSharedRouteMode] = useState<'walking' | 'transit' | null>(
    null,
  );
  const [shareMessage, setShareMessage] = useState('');
  const [shareLinkBanner, setShareLinkBanner] = useState('');
  const appliedShareKey = useRef('');
  const appliedQueryKey = useRef('');
  const locationRequestInProgress = useRef(false);
  const noticeClock = useActiveReferenceClock(publicNotices);
  const transitPlaces = useMemo(
    () =>
      transitDataset.stops.map((stop) =>
        transitStopAsPlace(stop, transitDataset, noticeClock),
      ),
    [noticeClock, transitDataset],
  );
  const routeablePlaces = useMemo(() => {
    const placeIds = new Set(places.map((place) => place.id));
    return [...places, ...transitPlaces.filter((place) => !placeIds.has(place.id))];
  }, [places, transitPlaces]);
  const locatedNotices = useMemo(
    () => locateActiveNotices(publicNotices, routeablePlaces, noticeClock),
    [noticeClock, publicNotices, routeablePlaces],
  );
  const activeSelectedNoticeId =
    noticeId && locatedNotices.some((item) => item.notice.publicId === noticeId)
      ? noticeId
      : null;
  const index = useMemo(() => createSearchIndex(routeablePlaces), [routeablePlaces]);
  const normalizedQuery = normalizeSearchText(query);
  const matchingPlaces = useMemo(() => {
    if (!query.trim()) return routeablePlaces;
    if (Array.from(normalizedQuery).length < 2) return [];
    return searchPlaces(index, query);
  }, [index, normalizedQuery, query, routeablePlaces]);
  const visiblePlaces = useMemo(
    () => filterPlacesByCategories(matchingPlaces, activeCategories),
    [activeCategories, matchingPlaces],
  );
  const mapPlaces = useMemo(
    () => filterPlacesByCategories(places, activeCategories),
    [activeCategories, places],
  );
  const selectedTransitLine = transitDataset.lines.find(
    (line) => line.id === selectedTransitLineId,
  );
  const selectedTransitStops = selectedTransitLine
    ? transitDataset.stops.filter((stop) =>
        selectedTransitLine.stopIds.includes(stop.id),
      )
    : [];
  const activeSelectedTransitStop = useMemo(
    () => transitStopForPlaceId(selectedId, transitDataset),
    [selectedId, transitDataset],
  );
  const transitValidityState = useMemo(
    () => effectiveTransitValidityState(transitDataset, noticeClock),
    [noticeClock, transitDataset],
  );
  const hasCategoryFilters = categories.some(
    (category) => !activeCategories.has(category.code),
  );

  useEffect(() => {
    let isCurrent = true;
    setCatalogState('loading');
    setFallback(null);
    setFeedFailure(null);
    const report = (cause: unknown) => {
      if (isCurrent) setFallback(classifyFailure(cause));
    };

    void Promise.all([
      repository.list(report),
      repository.categories?.(report) ?? defaultCategories,
      repository.accessibility?.(report) ?? [],
      repository.transit?.(report) ?? CAMPUS_TRANSIT,
    ])
      .then(([catalog, publishedCategories, resources, publishedTransit]) => {
        if (!isCurrent) return;
        setCategories(publishedCategories);
        setActiveCategories(
          new Set(publishedCategories.map((category) => category.code)),
        );
        setAccessibility(resources);
        setTransitDataset(publishedTransit);
        setSelectedTransitLineId((current) =>
          current && publishedTransit.lines.some((line) => line.id === current)
            ? current
            : null,
        );
        setSelectedTransitStopId((current) =>
          current && publishedTransit.stops.some((stop) => stop.id === current)
            ? current
            : null,
        );
        const categoryMap = new Map(
          publishedCategories.map((category) => [category.code, category]),
        );
        setPlaces(
          catalog.map((place) => ({
            ...place,
            iconText: categoryMap.get(place.category)?.iconText,
          })),
        );

        setCatalogState('ready');
      })
      .catch((cause) => {
        report(cause);
        if (isCurrent) setCatalogState('error');
      });

    return () => {
      isCurrent = false;
    };
  }, [loadAttempt, repository]);

  useEffect(() => {
    let isCurrent = true;
    void fetch(`${API_BASE_URL}/incidents`)
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new HttpFailure(response.status)),
      )
      .then((result: { incidents: PublicIncident[] }) => {
        if (isCurrent) setPublicIncidents(result.incidents);
      })
      .catch((cause) => {
        if (isCurrent) {
          setFeedFailure(classifyFailure(cause));
          setPublicIncidents([]);
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    let isCurrent = true;
    void fetch(`${API_BASE_URL}/notices`)
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new HttpFailure(response.status)),
      )
      .then((result: { items?: PublicNotice[] } | PublicNotice[]) => {
        if (isCurrent) {
          const items = Array.isArray(result) ? result : (result.items ?? []);
          setPublicNotices(items);
        }
      })
      .catch((cause) => {
        if (isCurrent) {
          setFeedFailure(classifyFailure(cause));
          setPublicNotices([]);
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (repeatQueryParam && appliedQueryKey.current !== repeatQueryParam) {
      appliedQueryKey.current = repeatQueryParam;
      setQuery(repeatQueryParam);
      setViewMode('list');
    }
  }, [repeatQueryParam]);

  useEffect(() => {
    if (catalogState !== 'ready') return;
    const shareTarget = parseCampusShareParams(rawParams);
    if (shareTarget.kind === 'none') return;
    const shareKey = JSON.stringify(shareTarget);
    if (appliedShareKey.current === shareKey) return;
    appliedShareKey.current = shareKey;

    if (shareTarget.kind === 'invalid') {
      setShareMessage(t('sharedLinkInvalidFallback'));
      return;
    }

    if (shareTarget.kind === 'place') {
      const targetPlace = routeablePlaces.find(
        (item) => item.id === shareTarget.placeId,
      );
      if (!targetPlace) {
        setShareMessage(t('sharedPlaceUnavailable'));
        return;
      }
      setShareMessage('');
      setSelectedId(targetPlace.id);
      const stop = transitStopForPlaceId(targetPlace.id, transitDataset);
      setSelectedTransitStopId(stop?.id ?? null);
      setViewMode('map');
      return;
    }

    const originResolved = resolveSharedEndpoint(
      shareTarget.origin,
      places,
      transitDataset,
      noticeClock,
    );
    const destinationResolved = resolveSharedEndpoint(
      shareTarget.destination,
      places,
      transitDataset,
      noticeClock,
    );
    if (
      originResolved.status === 'unavailable' ||
      destinationResolved.status === 'unavailable'
    ) {
      setShareMessage(t('sharedRouteUnavailable'));
      return;
    }

    setShareMessage('');
    if (originResolved.status === 'resolved') {
      setRouteOriginId(originResolved.placeId);
      setSharedOriginEndpoint(null);
    } else {
      setRouteOriginId(null);
      setSharedOriginEndpoint(shareTarget.origin);
    }
    if (destinationResolved.status === 'resolved') {
      setRouteDestinationId(destinationResolved.placeId);
      setSharedDestinationEndpoint(null);
      setSelectedId(destinationResolved.placeId);
    } else {
      setRouteDestinationId(null);
      setSharedDestinationEndpoint(shareTarget.destination);
    }
    setOriginUsesCurrentLocation(false);
    setSharedRouteMode(shareTarget.mode);
    setRouteExpandRequest((current) => current + 1);
    setViewMode('map');
  }, [
    catalogState,
    noticeClock,
    places,
    rawParams,
    routeablePlaces,
    t,
    transitDataset,
  ]);

  function clearSearch(): void {
    setQuery('');
    setSelectedId(null);
    setCategoryAnnouncement('');
    Keyboard.dismiss();
  }

  function selectPlace(place: Place): void {
    const categoryWasInactive = !activeCategories.has(place.category);

    if (categoryWasInactive) {
      setActiveCategories((current) => new Set(current).add(place.category));
      setCategoryAnnouncement(
        `Se ha activado la categoría ${placeCategoryName(place)} para mostrar ${place.name}.`,
      );
    } else {
      setCategoryAnnouncement('');
    }

    setSelectedId(place.id);
    const transitStop = transitStopForPlaceId(place.id, transitDataset);
    if (transitStop) {
      const servingLine = servingTransitLine(
        transitStop,
        selectedTransitLineId,
        transitDataset,
      );
      setSelectedTransitStopId(transitStop.id);
      setSelectedTransitLineId(servingLine?.id ?? null);
    } else {
      setSelectedTransitStopId(null);
      setSelectedTransitLineId(null);
    }
    setQuery(place.name);
    setShareLinkBanner('');
    setShareMessage('');
    setViewMode('map');
    Keyboard.dismiss();
    const cleanQuery = query.trim();
    if (Array.from(normalizeSearchText(cleanQuery)).length >= 2) {
      void recordHistory({ entryType: 'search', queryText: cleanQuery });
    }
  }

  async function handleShareSelectedPlace(
    placeId: string,
    label: string,
  ): Promise<void> {
    const url = createPlaceShareLink(placeId);
    const outcome = await sharePublicLink(label, url);
    setShareLinkBanner(
      outcome.copied
        ? `${t('shareLinkCopied')} ${outcome.url}`
        : `${t('shareLinkReady')} ${outcome.url}`,
    );
  }

  function toggleCategory(category: PlaceCategory): void {
    setActiveCategories((current) => togglePlaceCategory(current, category));

    if (
      activeCategories.has(category) &&
      places.find((place) => place.id === selectedId)?.category === category
    ) {
      setSelectedId(null);
    }

    setCategoryAnnouncement('');
  }

  function resetCategories(): void {
    setActiveCategories(new Set(categories.map((category) => category.code)));
    setCategoryAnnouncement('');
  }

  async function locateCurrentPosition(): Promise<void> {
    if (locationRequestInProgress.current) return;

    locationRequestInProgress.current = true;
    setLocationStatus('loading');

    try {
      const result = await requestCurrentLocation(locationGateway);
      setLocationStatus(result.status);

      if (result.status === 'located') {
        setCurrentLocation(result.coordinates);
        setViewMode('map');
        setLocationCenterRequest((current) => current + 1);
      } else if (result.status === 'permission-denied') {
        setLocationCanAskAgain(result.canAskAgain);
      }
    } finally {
      locationRequestInProgress.current = false;
    }
  }

  function showLocationDisclosure(): void {
    if (currentLocation) {
      setViewMode('map');
      setLocationCenterRequest((current) => current + 1);
      return;
    }

    if (Platform.OS === 'web') {
      setLocationDisclosureOpen(true);
      return;
    }

    Alert.alert(
      'Usar tu ubicación',
      'UniMovil solicitará permiso para obtener una posición aproximada y centrar el mapa cuando lo pidas. La posición se conserva solo en memoria. Al mostrarla, el proveedor cartográfico recibe las teselas del área visible y puede inferir la zona consultada; la aplicación no envía directamente tus coordenadas.',
      [
        { text: 'Ahora no', style: 'cancel' },
        { text: 'Continuar', onPress: () => void locateCurrentPosition() },
      ],
      { cancelable: true },
    );
  }

  async function openLocationSettings(): Promise<void> {
    try {
      await locationGateway.openSettings();
      setLocationStatus('idle');
    } catch {
      setLocationStatus('error');
    }
  }

  function retryLocation(): void {
    if (locationStatus === 'permission-denied' && !locationCanAskAgain) {
      void openLocationSettings();
      return;
    }

    showLocationDisclosure();
  }

  function retryCatalog(): void {
    setLoadAttempt((current) => current + 1);
  }

  function selectMapPlace(placeId: string): void {
    const place = routeablePlaces.find((item) => item.id === placeId);
    if (!place) return;
    if (mapSelectionTarget === 'origin') {
      setRouteOriginId(place.id);
      setOriginUsesCurrentLocation(false);
      setMapSelectionTarget(null);
      setSelectedId(place.id);
      return;
    }
    if (mapSelectionTarget === 'destination') {
      setRouteDestinationId(place.id);
      setMapSelectionTarget(null);
      setSelectedId(place.id);
      return;
    }
    selectPlace(place);
  }

  function planRouteToPlace(place: Place): void {
    setRouteDestinationId(place.id);
    setSelectedId(place.id);
    const transitStop = transitStopForPlaceId(place.id, transitDataset);
    setSelectedTransitStopId(transitStop?.id ?? null);
    setViewMode('map');
    setRouteExpandRequest((current) => current + 1);
    setMapSelectionTarget(null);
    const servingLine = transitStop
      ? servingTransitLine(transitStop, selectedTransitLineId, transitDataset)
      : undefined;
    setSelectedTransitLineId(servingLine?.id ?? null);
  }

  function planRouteToStop(stop: TransitStop): void {
    planRouteToPlace(transitStopAsPlace(stop, transitDataset, noticeClock));
    setSelectedTransitStopId(stop.id);
  }

  function selectTransitStop(stop: TransitStop): void {
    setSelectedTransitStopId(stop.id);
    const servingLine = servingTransitLine(stop, selectedTransitLineId, transitDataset);
    setSelectedTransitLineId(servingLine?.id ?? selectedTransitLineId);
    const placeId = transitStopAsPlace(stop, transitDataset, noticeClock).id;
    setSelectedId(placeId);
    if (mapSelectionTarget) {
      if (mapSelectionTarget === 'origin') {
        setRouteOriginId(placeId);
        setOriginUsesCurrentLocation(false);
      } else {
        setRouteDestinationId(placeId);
      }
      setMapSelectionTarget(null);
    }
  }

  function handleRouteChange(result: RouteResult | null): void {
    setRouteResult(result);
    if (result?.status !== 'found') setSelectedStepIndex(null);
  }

  const headerBar = (
    <View style={styles.header}>
      <Image
        accessibilityLabel="Marca de la Universidad Complutense de Madrid"
        accessible
        resizeMode="contain"
        source={UcmLogo}
        style={styles.logo}
      />
      <View style={styles.titleGroup}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('appName')}
        </Text>
        <Text style={styles.subtitle}>{t('campusSubtitle')}</Text>
      </View>
      <View style={styles.headerActions}>
        <Link href="/account" asChild>
          <Pressable accessibilityRole="button" style={styles.headerAction}>
            <Text style={styles.headerActionText}>{t('navAccount')}</Text>
          </Pressable>
        </Link>
        <Link href="/incidents" asChild>
          <Pressable accessibilityRole="button" style={styles.headerAction}>
            <Text style={styles.headerActionText}>{t('navIncidents')}</Text>
          </Pressable>
        </Link>
        <Link href={'/notices' as Href} asChild>
          <Pressable accessibilityRole="button" style={styles.headerAction}>
            <Text style={styles.headerActionText}>{t('navNotices')}</Text>
          </Pressable>
        </Link>
        <Link href={'/help' as Href} asChild>
          <Pressable accessibilityRole="button" style={styles.headerAction}>
            <Text style={styles.headerActionText}>{t('navHelp')}</Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );

  const searchBox =
    catalogState === 'ready' ? (
      <PlaceSearch
        onClear={clearSearch}
        onQueryChange={(value) => {
          setQuery(value);
          setSelectedId(null);
          setCategoryAnnouncement('');
        }}
        onSelect={selectPlace}
        places={routeablePlaces}
        query={query}
      />
    ) : (
      <View style={styles.searchPlaceholder}>
        {catalogState === 'loading' ? (
          <>
            <ActivityIndicator
              accessibilityLabel={t('loadingPlaces')}
              color={colors.googleBlue}
              size="small"
            />
            <Text style={styles.statusText}>{t('loadingPlaces')}</Text>
          </>
        ) : (
          <StateBanner state={fallback ?? 'unknown'} onRetry={retryCatalog} offline />
        )}
      </View>
    );

  const categoryFiltersBar = catalogState === 'ready' && (
    <PlaceCategoryFilters
      categories={categories}
      activeCategories={activeCategories}
      onReset={resetCategories}
      onToggle={toggleCategory}
    />
  );

  const announcementBanner = (categoryAnnouncement.length > 0 ||
    shareMessage.length > 0) && (
    <View style={styles.announcementPill}>
      {categoryAnnouncement.length > 0 && (
        <Text
          accessibilityLiveRegion="polite"
          style={styles.categoryAnnouncement}
          testID="category-announcement"
        >
          {categoryAnnouncement}
        </Text>
      )}
      {shareMessage.length > 0 && (
        <Text
          accessibilityRole="alert"
          style={styles.errorText}
          testID="shared-link-error"
        >
          {shareMessage}
        </Text>
      )}
    </View>
  );

  const selectedPlaceCard = selectedPlace ? (
    <View style={styles.placeCard}>
      <Text style={styles.placeCardTitle}>{selectedPlace.name}</Text>
      <Text style={styles.placeCardMeta}>
        {selectedPlace.name} · Fuente: {selectedPlace.source.name ?? 'OpenStreetMap'} ·{' '}
        {selectedPlace.source.url} {selectedPlace.source.license} · Fecha de
        comprobación: {selectedPlace.source.checkedAt}
      </Text>
      {selectedPlace.isOutdated && (
        <View style={styles.outdatedBadge}>
          <Text style={styles.outdatedText}>
            Información antigua · revisión pendiente.
          </Text>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          void handleShareSelectedPlace(selectedPlace.id, selectedPlace.name)
        }
        style={styles.sharePlaceButton}
        testID="share-place-button"
      >
        <Text style={styles.sharePlaceButtonText}>{t('sharePlace')}</Text>
      </Pressable>
      {shareLinkBanner ? (
        <Text
          accessibilityLiveRegion="polite"
          selectable
          style={styles.placeCardMeta}
          testID="share-place-feedback"
        >
          {shareLinkBanner}
        </Text>
      ) : null}
    </View>
  ) : activeSelectedTransitStop ? (
    <View style={styles.placeCard} testID="selected-transit-stop-card">
      <Text style={styles.placeCardTitle}>
        Parada {activeSelectedTransitStop.reference} · {activeSelectedTransitStop.name}
      </Text>
      <Text style={styles.placeCardMeta}>
        Origen:{' '}
        {transitRecordProvenanceLabel(activeSelectedTransitStop, transitDataset)} ·
        Última comprobación:{' '}
        {formatTransitTimestampDate(transitDataset.source.checkedAt)}
      </Text>
      {activeSelectedTransitStop.sourceKind === 'manual' &&
      activeSelectedTransitStop.manualQualityStatus === 'provisional' ? (
        <View style={styles.outdatedBadge}>
          <Text style={styles.outdatedText}>
            Dato manual provisional · pendiente de confirmación.
          </Text>
        </View>
      ) : activeSelectedTransitStop.sourceKind !== 'manual' &&
        transitValidityState === 'outdated' ? (
        <View style={styles.outdatedBadge}>
          <Text style={styles.outdatedText}>
            Horario GTFS desactualizado · periodo de servicio vencido.
          </Text>
        </View>
      ) : activeSelectedTransitStop.sourceKind !== 'manual' &&
        transitValidityState === 'unknown' ? (
        <View style={styles.outdatedBadge}>
          <Text style={styles.outdatedText}>
            Vigencia del horario GTFS no declarada.
          </Text>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          void handleShareSelectedPlace(
            `emt-stop-${activeSelectedTransitStop.id}`,
            activeSelectedTransitStop.name,
          )
        }
        style={styles.sharePlaceButton}
        testID="share-place-button"
      >
        <Text style={styles.sharePlaceButtonText}>{t('sharePlace')}</Text>
      </Pressable>
      {shareLinkBanner ? (
        <Text
          accessibilityLiveRegion="polite"
          selectable
          style={styles.placeCardMeta}
          testID="share-place-feedback"
        >
          {shareLinkBanner}
        </Text>
      ) : null}
    </View>
  ) : null;

  const toolsStack = (
    <View style={styles.toolsStack}>
      {catalogState === 'ready' && (fallback || feedFailure) ? (
        <StateBanner
          state={fallback ?? feedFailure ?? 'unknown'}
          offline={!!fallback}
          onRetry={retryCatalog}
        />
      ) : null}
      {catalogState === 'ready' && places.length === 0 ? (
        <StateBanner state="empty" />
      ) : null}
      <RoutePlanner
        accessibility={accessibility}
        currentLocation={currentLocation}
        destinationId={routeDestinationId}
        expandRequest={routeExpandRequest}
        mapSelectionTarget={mapSelectionTarget}
        notices={publicNotices}
        onDestinationChange={(placeId) => {
          setRouteDestinationId(placeId);
          const transitStop = transitStopForPlaceId(placeId, transitDataset);
          if (transitStop) {
            setSelectedTransitStopId(transitStop.id);
            setSelectedTransitLineId(
              servingTransitLine(transitStop, selectedTransitLineId, transitDataset)
                ?.id ?? null,
            );
          }
        }}
        onOriginChange={(placeId) => {
          setRouteOriginId(placeId);
          setOriginUsesCurrentLocation(false);
        }}
        onSelectTransitLine={(lineId) => {
          setSelectedTransitLineId(lineId);
          setSelectedTransitStopId(null);
        }}
        onPickOnMap={setMapSelectionTarget}
        onRouteChange={handleRouteChange}
        onTransitRouteChange={setActiveTransitRoute}
        onSelectStep={setSelectedStepIndex}
        onUseCurrentLocation={() => {
          setRouteOriginId(null);
          setOriginUsesCurrentLocation(true);
          showLocationDisclosure();
        }}
        originId={routeOriginId}
        originUsesCurrentLocation={originUsesCurrentLocation}
        places={routeablePlaces}
        requestedMode={sharedRouteMode}
        selectedStepIndex={selectedStepIndex}
        sharedDestinationEndpoint={sharedDestinationEndpoint}
        sharedOriginEndpoint={sharedOriginEndpoint}
        transitDataset={transitDataset}
      />

      <NearbyPlaces
        currentLocation={currentLocation}
        onRequestLocation={showLocationDisclosure}
        onRouteToPlace={planRouteToPlace}
        onViewPlace={selectPlace}
        places={routeablePlaces}
      />

      <TransitPanel
        dataset={transitDataset}
        onRouteToStop={planRouteToStop}
        onSelectLine={(line: TransitLine) => {
          setActiveTransitRoute(null);
          setSelectedTransitLineId(line.id);
          setSelectedTransitStopId(null);
          setViewMode('map');
        }}
        onSelectStop={selectTransitStop}
        selectedLineId={selectedTransitLineId}
        selectedStopId={selectedTransitStopId}
      />

      <MobilityResourcesPanel
        accessibility={accessibility}
        currentLocation={currentLocation}
        onRequestLocation={showLocationDisclosure}
        onRouteToPlace={planRouteToPlace}
        onViewPlace={selectPlace}
        places={routeablePlaces}
      />
    </View>
  );

  const mapActionButtons = (
    <View style={styles.mapActions}>
      <Pressable
        accessibilityHint={
          currentLocation
            ? 'Vuelve a centrar el mapa en la posición guardada en memoria.'
            : 'Muestra información sobre el uso antes de solicitar permiso.'
        }
        accessibilityLabel={
          currentLocation
            ? 'Centrar el mapa en tu ubicación'
            : 'Mostrar mi ubicación aproximada'
        }
        accessibilityRole="button"
        accessibilityState={{ disabled: locationStatus === 'loading' }}
        disabled={locationStatus === 'loading'}
        onPress={showLocationDisclosure}
        style={({ pressed }) => [
          styles.locationButton,
          locationStatus === 'loading' && styles.disabled,
          pressed && styles.pressed,
        ]}
        testID="show-current-location"
      >
        <Text accessibilityElementsHidden style={styles.locationButtonIcon}>
          ◎
        </Text>
        <Text style={styles.locationButtonText}>{t('navLocation')}</Text>
      </Pressable>
      <Pressable
        accessibilityLabel={
          viewMode === 'map' ? 'Mostrar lista de lugares' : 'Mostrar mapa del campus'
        }
        accessibilityRole="button"
        accessibilityState={{ disabled: catalogState !== 'ready' }}
        disabled={catalogState !== 'ready'}
        onPress={() => setViewMode(viewMode === 'map' ? 'list' : 'map')}
        style={({ pressed }) => [
          styles.viewToggle,
          catalogState !== 'ready' && styles.disabled,
          pressed && styles.pressed,
        ]}
        testID="toggle-map-list"
      >
        <Text style={styles.viewToggleText}>
          {viewMode === 'map' ? t('navList') : t('navMap')}
        </Text>
      </Pressable>
    </View>
  );

  const locationOverlay = (locationStatus !== 'idle' || locationDisclosureOpen) && (
    <View style={styles.locationOverlayStack}>
      {locationStatus !== 'idle' && (
        <View style={styles.locationFeedback} testID="location-feedback">
          {locationStatus === 'loading' && (
            <ActivityIndicator color={colors.googleBlue} size="small" />
          )}
          <Text
            accessibilityLiveRegion={
              locationStatus === 'loading' || locationStatus === 'located'
                ? 'polite'
                : 'assertive'
            }
            accessibilityRole={
              locationStatus === 'permission-denied' ||
              locationStatus === 'services-disabled' ||
              locationStatus === 'unavailable' ||
              locationStatus === 'error'
                ? 'alert'
                : undefined
            }
            style={styles.locationMessage}
          >
            {locationStatus === 'loading'
              ? 'Buscando una posición aproximada…'
              : locationStatus === 'located'
                ? 'Se muestra tu ubicación aproximada en el mapa.'
                : locationStatus === 'permission-denied'
                  ? locationCanAskAgain
                    ? 'No se concedió el permiso. Puedes seguir usando el mapa manualmente.'
                    : 'El permiso está bloqueado. Puedes activarlo en Ajustes.'
                  : locationStatus === 'services-disabled'
                    ? 'La ubicación del dispositivo está desactivada. El mapa manual sigue disponible.'
                    : locationStatus === 'unavailable'
                      ? 'No se obtuvo una posición ahora. Puedes volver a intentarlo.'
                      : 'No se pudo consultar la ubicación. Puedes volver a intentarlo.'}
          </Text>
          {locationStatus !== 'loading' && locationStatus !== 'located' && (
            <Pressable
              accessibilityRole="button"
              onPress={retryLocation}
              style={({ pressed }) => [styles.locationRetry, pressed && styles.pressed]}
              testID="retry-location"
            >
              <Text style={styles.locationRetryText}>
                {locationStatus === 'permission-denied' && !locationCanAskAgain
                  ? 'Abrir Ajustes'
                  : 'Reintentar'}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {locationDisclosureOpen && (
        <View accessibilityRole="alert" style={styles.locationDisclosure}>
          <Text style={styles.locationDisclosureTitle}>Usar tu ubicación</Text>
          <Text style={styles.locationMessage}>
            UniMovil pedirá permiso para obtener una posición aproximada y centrar el
            mapa. La posición se conserva solo en memoria. El proveedor cartográfico
            recibe las teselas del área visible y puede inferir la zona consultada; la
            aplicación no envía directamente tus coordenadas.
          </Text>
          <View style={styles.disclosureActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLocationDisclosureOpen(false)}
              style={styles.locationRetry}
            >
              <Text style={styles.locationRetryText}>Ahora no</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setLocationDisclosureOpen(false);
                void locateCurrentPosition();
              }}
              style={styles.locationConfirm}
            >
              <Text style={styles.locationConfirmText}>Continuar</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );

  const mapNode = (
    <CampusMap
      onSelect={(placeId) => {
        selectMapPlace(placeId);
      }}
      currentLocation={currentLocation}
      locationCenterRequest={locationCenterRequest}
      onResetFilters={resetCategories}
      onSelectTransitStop={selectTransitStop}
      places={mapPlaces}
      selectedId={selectedId}
      selectedTransitLine={activeTransitRoute ? null : (selectedTransitLine ?? null)}
      transitRoute={activeTransitRoute}
      transitStops={
        activeTransitRoute
          ? [activeTransitRoute.originStop, activeTransitRoute.destinationStop]
          : selectedTransitStops
      }
      incidents={publicIncidents}
      onSelectIncident={(publicId) =>
        router.push(`/incidents?incidentId=${encodeURIComponent(publicId)}`)
      }
      notices={locatedNotices}
      selectedNoticeId={activeSelectedNoticeId}
      onSelectNotice={(publicId) =>
        router.push(`/notices?noticeId=${encodeURIComponent(publicId)}` as Href)
      }
      route={
        activeTransitRoute
          ? null
          : routeResult?.status === 'found'
            ? routeResult.route
            : null
      }
      highlightedStepIndex={activeTransitRoute ? null : selectedStepIndex}
      showEmptyState={
        catalogState === 'ready' &&
        mapPlaces.length === 0 &&
        !activeTransitRoute &&
        selectedTransitStops.length === 0
      }
    />
  );

  const listNode = catalogState === 'ready' && (
    <ScrollView
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
      style={styles.listViewport}
    >
      <PlaceResults
        onClear={clearSearch}
        onSelect={selectPlace}
        onResetFilters={resetCategories}
        places={visiblePlaces}
        query={query}
        selectedId={selectedId}
        hasCategoryFilters={hasCategoryFilters}
      />
      {!isWide && <MapAttribution />}
    </ScrollView>
  );

  if (isWide) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.wideLayout}>
          <View style={styles.sidebar}>
            <View style={styles.sidebarTop}>
              {headerBar}
              {searchBox}
            </View>
            <ScrollView
              contentContainerStyle={styles.sidebarScrollContent}
              keyboardShouldPersistTaps="handled"
              style={styles.sidebarScroll}
            >
              {selectedPlaceCard}
              {toolsStack}
            </ScrollView>
            <View style={styles.sidebarFooter}>
              <MapAttribution />
            </View>
          </View>

          <View style={styles.mapStage}>
            {viewMode === 'map' ? (
              <>
                {mapNode}
                <View pointerEvents="box-none" style={styles.floatingTopWide}>
                  {categoryFiltersBar}
                  {announcementBanner}
                </View>
                <View pointerEvents="box-none" style={styles.floatingBottomRight}>
                  {mapActionButtons}
                </View>
                {locationOverlay && (
                  <View pointerEvents="box-none" style={styles.floatingBottomLeft}>
                    {locationOverlay}
                  </View>
                )}
              </>
            ) : (
              <View style={styles.listStage}>
                <View style={styles.listStageTop}>
                  <View style={styles.listStageFilterRow}>
                    <View style={styles.listFilterFlex}>{categoryFiltersBar}</View>
                    {mapActionButtons}
                  </View>
                  {announcementBanner}
                  {locationOverlay}
                </View>
                <View style={styles.listStageBody}>{listNode}</View>
              </View>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.mobileLayout}>
        <View style={styles.mobileTopBar}>
          {headerBar}
          <View style={styles.searchSlot}>{searchBox}</View>
          {categoryFiltersBar}
          {announcementBanner}
          {viewMode === 'list' && (
            <View style={styles.mobileListBar}>{mapActionButtons}</View>
          )}
          {locationOverlay}
        </View>

        <View style={styles.mobileMapViewport}>
          {viewMode === 'map' ? (
            <>
              {mapNode}
              <View pointerEvents="box-none" style={styles.floatingBottomRightMobile}>
                {mapActionButtons}
              </View>
            </>
          ) : (
            <View style={styles.mobileListBody}>
              {selectedPlaceCard}
              {listNode}
            </View>
          )}
        </View>

        {viewMode === 'map' && (
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHandle} />
            <ScrollView
              contentContainerStyle={styles.sheetContent}
              keyboardShouldPersistTaps="handled"
            >
              {selectedPlaceCard}
              {toolsStack}
              <MapAttribution />
            </ScrollView>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  wideLayout: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.canvas,
  },
  sidebar: {
    width: 400,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    zIndex: 25,
    elevation: 6,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 2, height: 0 },
  },
  sidebarTop: {
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    backgroundColor: colors.surface,
    zIndex: 40,
  },
  sidebarScroll: {
    flex: 1,
  },
  sidebarScrollContent: {
    gap: 10,
    padding: 14,
  },
  sidebarFooter: {
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.surfaceAlt,
  },
  mapStage: {
    flex: 1,
    position: 'relative',
    minWidth: 0,
  },
  floatingTopWide: {
    position: 'absolute',
    top: 14,
    left: 16,
    right: 16,
    gap: 8,
    zIndex: 15,
  },
  floatingBottomRight: {
    position: 'absolute',
    bottom: 24,
    right: 64,
    zIndex: 15,
  },
  floatingBottomLeft: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    maxWidth: 380,
    zIndex: 20,
  },
  searchSlot: {
    zIndex: 40,
  },
  listStage: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  listStageTop: {
    gap: 8,
    padding: 16,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  listStageFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  listFilterFlex: {
    flex: 1,
    minWidth: 0,
  },
  listStageBody: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  mobileLayout: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  mobileTopBar: {
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    zIndex: 30,
  },
  mobileListBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  mobileMapViewport: {
    flex: 1,
    minHeight: 240,
    position: 'relative',
  },
  mobileListBody: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    backgroundColor: colors.canvas,
  },
  floatingBottomRightMobile: {
    position: 'absolute',
    bottom: 14,
    right: 64,
    zIndex: 15,
  },
  bottomSheet: {
    maxHeight: '42%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    elevation: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  sheetContent: {
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 14,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  titleGroup: {
    flex: 1,
    minWidth: 120,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  headerAction: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: colors.canvas,
  },
  headerActionText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
  },
  title: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 11,
  },
  searchPlaceholder: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 28,
    backgroundColor: colors.surface,
  },
  statusText: {
    color: colors.muted,
    fontSize: 14,
  },
  catalogError: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  errorText: {
    flex: 1,
    color: colors.error,
    fontSize: 13,
    lineHeight: 19,
  },
  retryButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.googleBlueSoft,
  },
  retryText: {
    color: colors.googleBlueDark,
    fontSize: 12,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
  announcementPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  categoryAnnouncement: {
    color: colors.googleBlueDark,
    fontSize: 12,
    fontWeight: '600',
  },
  placeCard: {
    gap: 6,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderLeftWidth: 4,
    borderLeftColor: colors.googleBlue,
  },
  placeCardTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  placeCardMeta: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  outdatedBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
  },
  outdatedText: {
    color: '#92400E',
    fontSize: 11,
    fontWeight: '700',
  },
  toolsStack: {
    gap: 8,
  },
  mapActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
  },
  locationButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  locationButtonIcon: {
    color: colors.googleBlue,
    fontSize: 18,
    fontWeight: '700',
  },
  locationButtonText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  viewToggle: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.googleBlue,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  viewToggleText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '600',
  },
  locationOverlayStack: {
    gap: 8,
  },
  locationFeedback: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  locationMessage: {
    flex: 1,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 17,
  },
  locationDisclosure: {
    gap: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
    elevation: 6,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  locationDisclosureTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  disclosureActions: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
  },
  locationRetry: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.canvas,
  },
  locationRetryText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  locationConfirm: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.googleBlue,
  },
  locationConfirmText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.55,
  },
  listViewport: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 16,
  },
  sharePlaceButton: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.googleBlueSoft,
  },
  sharePlaceButtonText: {
    color: colors.googleBlueDark,
    fontSize: 12,
    fontWeight: '700',
  },
});
