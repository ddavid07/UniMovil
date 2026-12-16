import { usePreferences } from '../../../shared/preferences/PreferencesContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  ZoomControl,
} from 'react-leaflet';
import { divIcon, latLngBounds } from 'leaflet';
import type { FeatureCollection, Polygon } from 'geojson';
import type { PlaceCoordinates } from '../domain/places';
import { placeCategoryName, CATEGORY_SYMBOLS, type Place } from '../domain/places';
import { CAMPUS_BOUNDARY, CAMPUS_VIEW_BOUNDS } from '../data/campus-boundary';
import { colors } from '../../../shared/theme';
import { OSM_TILE_URL } from './map-style';
import type { WalkingRoute } from '../domain/routing';
import type { TransitLine, TransitRoute, TransitStop } from '../domain/transit';
import type { PublicIncident } from '@unimovil/contracts';
import type { LocatedNotice } from '../../notices/domain/notice-location';
import {
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_STATUS_LABELS,
} from '../../incidents/labels';

const CAMPUS_BOUNDS = latLngBounds(
  [CAMPUS_VIEW_BOUNDS[1], CAMPUS_VIEW_BOUNDS[0]],
  [CAMPUS_VIEW_BOUNDS[3], CAMPUS_VIEW_BOUNDS[2]],
);

const CAMPUS_CENTER_LAT = (CAMPUS_VIEW_BOUNDS[1] + CAMPUS_VIEW_BOUNDS[3]) / 2;
const CAMPUS_CENTER_LNG = (CAMPUS_VIEW_BOUNDS[0] + CAMPUS_VIEW_BOUNDS[2]) / 2;
const LOCK_LAT_SPAN = 0.035;
const LOCK_LNG_SPAN = 0.045;

const PADDED_CAMPUS_BOUNDS = latLngBounds(
  [CAMPUS_CENTER_LAT - LOCK_LAT_SPAN, CAMPUS_CENTER_LNG - LOCK_LNG_SPAN],
  [CAMPUS_CENTER_LAT + LOCK_LAT_SPAN, CAMPUS_CENTER_LNG + LOCK_LNG_SPAN],
);

interface CampusMapProps {
  places: readonly Place[];
  selectedId: string | null;
  onSelect: (placeId: string) => void;
  currentLocation?: PlaceCoordinates | null;
  locationCenterRequest?: number;
  showEmptyState?: boolean;
  onResetFilters?: () => void;
  route?: WalkingRoute | null;
  highlightedStepIndex?: number | null;
  selectedTransitLine?: TransitLine | null;
  transitRoute?: TransitRoute | null;
  transitStops?: readonly TransitStop[];
  onSelectTransitStop?: (stop: TransitStop) => void;
  incidents?: readonly PublicIncident[];
  onSelectIncident?: (publicId: string) => void;
  notices?: readonly LocatedNotice[];
  selectedNoticeId?: string | null;
  onSelectNotice?: (publicId: string) => void;
}

interface MapCameraProps {
  selectedCoordinates?: PlaceCoordinates;
  currentLocation: PlaceCoordinates | null;
  locationCenterRequest: number;
}

function MapCamera({
  selectedCoordinates,
  currentLocation,
  locationCenterRequest,
}: MapCameraProps) {
  const map = useMap();

  useEffect(() => {
    if (selectedCoordinates) {
      map.flyTo([selectedCoordinates.latitude, selectedCoordinates.longitude], 16, {
        duration: 0.65,
      });
    }
  }, [map, selectedCoordinates]);

  useEffect(() => {
    if (!currentLocation || locationCenterRequest === 0) return;
    map.flyTo([currentLocation.latitude, currentLocation.longitude], 16, {
      duration: 0.65,
    });
  }, [currentLocation, locationCenterRequest, map]);

  return null;
}

function MapReady({ onReady }: { onReady: () => void }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    map.fitBounds(CAMPUS_BOUNDS, { padding: [24, 24] });
    onReady();
    const container = map.getContainer();
    // Leaflet focuses the map on mousedown. Keep nested scroll views still until click.
    const focusMap = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest('.leaflet-marker-icon')
      ) {
        container.focus({ preventScroll: true });
      }
    };
    container.addEventListener('mousedown', focusMap, true);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => map.invalidateSize());
    observer?.observe(container);
    return () => {
      container.removeEventListener('mousedown', focusMap, true);
      observer?.disconnect();
    };
  }, [map, onReady]);
  return null;
}

function categoryIcon(place: Place) {
  const html = document.createElement('span');
  html.className = 'campus-marker';
  html.setAttribute('aria-hidden', 'true');
  html.textContent = place.iconText ?? CATEGORY_SYMBOLS[place.category] ?? '•';
  return divIcon({
    className: 'campus-marker-icon',
    html,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function incidentIcon() {
  return divIcon({
    className: 'incident-marker-icon',
    html: '<span class="incident-marker" aria-hidden="true"><span>!</span></span>',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function noticeIcon(isSelected: boolean) {
  return divIcon({
    className: 'notice-marker-icon',
    html: `<span class="notice-marker${isSelected ? ' notice-marker-selected' : ''}" aria-hidden="true">i</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export function LeafletCampusMap({
  places,
  selectedId,
  onSelect,
  currentLocation = null,
  locationCenterRequest = 0,
  showEmptyState = false,
  onResetFilters = () => undefined,
  route = null,
  highlightedStepIndex = null,
  selectedTransitLine = null,
  transitRoute = null,
  transitStops = [],
  onSelectTransitStop = () => undefined,
  incidents = [],
  onSelectIncident = () => undefined,
  notices = [],
  selectedNoticeId = null,
  onSelectNotice = () => undefined,
}: CampusMapProps) {
  const { t } = usePreferences();
  const [mapState, setMapState] = useState<'loading' | 'ready' | 'error'>('loading');
  const handleMapReady = useCallback(() => setMapState('ready'), []);
  const [tileAttempt, setTileAttempt] = useState(0);
  const selectedPlace = places.find((place) => place.id === selectedId);
  const selectedTransitStop = transitStops.find(
    (stop) => selectedId === `emt-stop-${stop.id}`,
  );
  const selectedNotice = notices.find(
    ({ notice }) => notice.publicId === selectedNoticeId,
  );
  const selectedCoordinates =
    selectedNotice?.coordinates ??
    selectedPlace?.coordinates ??
    selectedTransitStop?.coordinates;
  const step =
    highlightedStepIndex === null ? undefined : route?.steps[highlightedStepIndex];
  const outlineStyle = useMemo(
    () => ({
      color: colors.universityRedDark,
      weight: 2,
      fillColor: colors.universityRed,
      fillOpacity: 0.035,
    }),
    [],
  );

  useEffect(() => {
    if (mapState !== 'loading') return undefined;
    const timer = setTimeout(() => setMapState('error'), 18_000);
    return () => clearTimeout(timer);
  }, [mapState]);

  function retryMap(): void {
    setMapState('loading');
    setTileAttempt((attempt) => attempt + 1);
  }

  return (
    <View style={styles.container}>
      {mapState === 'error' && (
        <View style={styles.errorPanel}>
          <Text accessibilityRole="alert" style={styles.errorTitle}>
            No se pudo cargar el mapa base.
          </Text>
          <Text style={styles.errorText}>{t('localMode')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={retryMap}
            style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
          >
            <Text style={styles.retryText}>Reintentar mapa</Text>
          </Pressable>
        </View>
      )}
      <MapContainer
        aria-label="Mapa interactivo del Campus de Moncloa. La lista de lugares ofrece una alternativa textual."
        bounds={CAMPUS_BOUNDS}
        boundsOptions={{ padding: [24, 24] }}
        className="campus-leaflet-map"
        maxBounds={PADDED_CAMPUS_BOUNDS}
        maxBoundsViscosity={0.7}
        maxZoom={18.5}
        minZoom={12}
        scrollWheelZoom
        whenReady={handleMapReady}
        zoomControl={false}
      >
        <ZoomControl position="bottomright" />
        <MapReady onReady={handleMapReady} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
          eventHandlers={{
            tileerror: () => setMapState('error'),
            tileload: () => setMapState('ready'),
          }}
          key={tileAttempt}
          maxZoom={19}
          url={OSM_TILE_URL}
        />
        <GeoJSON
          data={CAMPUS_BOUNDARY as FeatureCollection<Polygon>}
          style={outlineStyle}
        />
        {places.map((place) => (
          <Marker
            alt={`${place.name}, ${placeCategoryName(place)}`}
            eventHandlers={{
              click: (event) => {
                event?.target?.closeTooltip?.();
                onSelect(place.id);
              },
            }}
            icon={categoryIcon(place)}
            key={place.id}
            keyboard
            position={[place.coordinates.latitude, place.coordinates.longitude]}
            title={`${place.name}, ${placeCategoryName(place)}`}
          >
            <Tooltip direction="top">{place.name}</Tooltip>
          </Marker>
        ))}
        {transitRoute && (
          <>
            <Polyline
              positions={transitRoute.walkingToStop.coordinates.map((point) => [
                point.latitude,
                point.longitude,
              ])}
              pathOptions={{
                color: colors.muted,
                weight: 4,
                opacity: 0.9,
                dashArray: '6, 8',
              }}
            />
            {transitRoute.rideSegments.map((segment, index) => (
              <Polyline
                key={`${transitRoute.lineId}-ride-${index}`}
                positions={segment.map((point) => [point.latitude, point.longitude])}
                pathOptions={{
                  color: transitRoute.lineColor || colors.googleBlue,
                  weight: 6,
                  opacity: 0.95,
                }}
              />
            ))}
            <Polyline
              positions={transitRoute.walkingFromStop.coordinates.map((point) => [
                point.latitude,
                point.longitude,
              ])}
              pathOptions={{
                color: colors.muted,
                weight: 4,
                opacity: 0.9,
                dashArray: '6, 8',
              }}
            />
          </>
        )}
        {selectedTransitLine?.patterns.flatMap((pattern) =>
          pattern.shapes.map((shape, index) => (
            <Polyline
              key={`${selectedTransitLine.id}-${pattern.id}-shape-${index}`}
              positions={shape.map(([longitude, latitude]) => [latitude, longitude])}
              pathOptions={{
                color: selectedTransitLine.color,
                weight: 5,
                opacity: 0.85,
              }}
            />
          )),
        )}
        {transitStops.map((stop) => {
          const isBoardingStop = transitRoute?.originStop.id === stop.id;
          const isAlightingStop = transitRoute?.destinationStop.id === stop.id;
          const tooltipLabel = isBoardingStop
            ? `Subida · ${stop.name}`
            : isAlightingStop
              ? `Bajada · ${stop.name}`
              : stop.name;
          return (
            <Marker
              alt={`${stop.name}, parada de autobús`}
              eventHandlers={{
                click: (event) => {
                  event?.target?.closeTooltip?.();
                  onSelectTransitStop(stop);
                },
              }}
              icon={divIcon({
                className: `transit-stop-icon${stop.id === selectedTransitStop?.id || isBoardingStop || isAlightingStop ? ' transit-stop-icon-selected' : ''}`,
                html: '<span class="transit-stop-marker" aria-hidden="true">B</span>',
                iconSize: [28, 28],
                iconAnchor: [14, 14],
              })}
              key={stop.id}
              keyboard
              position={[stop.coordinates.latitude, stop.coordinates.longitude]}
              title={`${stop.name}, parada de autobús`}
            >
              <Tooltip direction="top">{tooltipLabel}</Tooltip>
            </Marker>
          );
        })}
        {incidents.map((incident) => (
          <Marker
            alt={`Incidencia pública: ${INCIDENT_CATEGORY_LABELS[incident.category]}, ${INCIDENT_STATUS_LABELS[incident.status]}`}
            eventHandlers={{
              click: (event) => {
                event?.target?.closeTooltip?.();
                onSelectIncident(incident.publicId);
              },
            }}
            icon={incidentIcon()}
            key={incident.publicId}
            keyboard
            position={[incident.latitude, incident.longitude]}
            title={`Incidencia pública: ${INCIDENT_CATEGORY_LABELS[incident.category]}, ${INCIDENT_STATUS_LABELS[incident.status]}`}
          >
            <Tooltip>
              {INCIDENT_CATEGORY_LABELS[incident.category]} ·{' '}
              {INCIDENT_STATUS_LABELS[incident.status]}
            </Tooltip>
          </Marker>
        ))}
        {notices.map(({ notice, coordinates }) => {
          const isSelected = notice.publicId === selectedNoticeId;
          const label = `Aviso: ${notice.title}, zona ${notice.affectedZone}`;
          return (
            <Marker
              alt={`${label}${isSelected ? ', seleccionado' : ''}`}
              eventHandlers={{
                click: (event) => {
                  event?.target?.closeTooltip?.();
                  onSelectNotice(notice.publicId);
                },
              }}
              icon={noticeIcon(isSelected)}
              key={notice.publicId}
              keyboard
              position={[coordinates.latitude, coordinates.longitude]}
              title={label}
              zIndexOffset={isSelected ? 1200 : 1000}
            >
              <Tooltip>{notice.title}</Tooltip>
            </Marker>
          );
        })}
        {currentLocation && (
          <CircleMarker
            center={[currentLocation.latitude, currentLocation.longitude]}
            pathOptions={{
              color: '#FFFFFF',
              fillColor: colors.googleBlue,
              fillOpacity: 1,
              weight: 3,
            }}
            radius={9}
          >
            <Tooltip direction="top">Tu ubicación aproximada</Tooltip>
          </CircleMarker>
        )}
        {route && (
          <>
            <Polyline
              positions={route.coordinates.map((point) => [
                point.latitude,
                point.longitude,
              ])}
              pathOptions={{ color: colors.surface, weight: 10, interactive: false }}
            />
            <Polyline
              positions={route.coordinates.map((point) => [
                point.latitude,
                point.longitude,
              ])}
              pathOptions={{ color: colors.primary, weight: 6 }}
            />
          </>
        )}
        {step && (
          <Polyline
            positions={step.coordinates.map((point) => [
              point.latitude,
              point.longitude,
            ])}
            pathOptions={{ color: colors.googleBlueDark, weight: 8, opacity: 0.98 }}
          />
        )}
        <MapCamera
          currentLocation={currentLocation}
          locationCenterRequest={locationCenterRequest}
          selectedCoordinates={selectedCoordinates}
        />
      </MapContainer>

      {mapState === 'loading' && (
        <View accessibilityLiveRegion="polite" style={styles.loadingOverlay}>
          <ActivityIndicator color={colors.universityRed} size="small" />
          <Text style={styles.loadingText}>Cargando el mapa…</Text>
        </View>
      )}
      {showEmptyState && mapState !== 'error' && (
        <View style={styles.emptyPlaces}>
          <Text style={styles.emptyPlacesText}>
            No hay lugares visibles con estas categorías.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onResetFilters}
            style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
          >
            <Text style={styles.retryText}>Restablecer categorías</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, flexShrink: 1, minHeight: 260, overflow: 'hidden' },
  loadingOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  loadingText: { color: colors.muted, fontSize: 13 },
  errorPanel: {
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  errorTitle: { color: colors.error, fontWeight: '700' },
  errorText: { color: colors.muted, lineHeight: 19 },
  retryButton: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 10 },
  retryText: { color: colors.universityRedDark, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  emptyPlaces: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  emptyPlacesText: { color: colors.ink, flex: 1, fontSize: 13 },
});
