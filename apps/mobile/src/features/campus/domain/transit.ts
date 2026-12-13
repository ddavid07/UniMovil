import {
  evaluateGtfsServiceValidity,
  type ManualTransitQualityStatus,
  type TransitFeedValidityState,
  type TransitSourceKind,
} from '@unimovil/contracts';
import transitData from '../data/campus-transit.json';
import {
  calculateWalkingRoute,
  CAMPUS_ROUTING_NETWORK,
  type WalkingRoute,
} from './routing';
import type { Place, PlaceCoordinates } from './places';

export interface TransitStop {
  id: string;
  name: string;
  reference: string;
  coordinates: PlaceCoordinates;
  url: string;
  sourceKind?: TransitSourceKind;
  manualQualityStatus?: ManualTransitQualityStatus | null;
}

export interface TransitTripSchedule {
  serviceId: string;
  arrivals: readonly number[];
  departures: readonly number[];
}

export interface TransitPattern {
  id: string;
  directionId: string;
  headsign: string;
  stopIds: readonly string[];
  shapeDistances: readonly (number | null)[];
  shapes: readonly (readonly (readonly [number, number])[])[];
  trips: readonly TransitTripSchedule[];
}

export interface TransitLine {
  id: string;
  reference: string;
  name: string;
  url: string;
  color: string;
  textColor: string;
  stopIds: readonly string[];
  patterns: readonly TransitPattern[];
  sourceKind?: TransitSourceKind;
  manualQualityStatus?: ManualTransitQualityStatus | null;
}

export interface TransitService {
  id: string;
  startDate: string;
  endDate: string;
  weekdays: readonly [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

export interface TransitServiceException {
  serviceId: string;
  date: string;
  active: boolean;
}

export interface TransitDataset {
  source: {
    name: string;
    datasetUrl: string;
    downloadUrl?: string;
    license: string;
    licenseUrl: string;
    checkedAt: string | null;
    updatedAt: string | null;
    lastImportedAt?: string | null;
    declaredServiceStart?: string | null;
    declaredServiceEnd?: string | null;
    validityState?: TransitFeedValidityState;
    timeZone: string;
    archiveSha256: string | null;
    campusBoundarySource?: string;
    campusBoundaryLicense?: string;
    schedulesAreRealtime: false;
  };
  services: readonly TransitService[];
  serviceExceptions: readonly TransitServiceException[];
  lines: readonly TransitLine[];
  stops: readonly TransitStop[];
}

export interface ScheduledDeparture {
  lineId: string;
  lineReference: string;
  headsign: string;
  scheduledTime: string;
  minutesUntil: number;
  serviceDate: string;
}

export interface TransitRoute {
  lineId: string;
  lineReference: string;
  lineColor: string;
  headsign: string;
  originStop: TransitStop;
  destinationStop: TransitStop;
  walkingToStop: WalkingRoute;
  walkingFromStop: WalkingRoute;
  rideSegments: readonly (readonly PlaceCoordinates[])[];
  walkingToStopDistanceMeters: number;
  walkingFromStopDistanceMeters: number;
  walkingDistanceMeters: number;
  transitDistanceMeters: number;
  totalDistanceMeters: number;
  waitMinutes: number;
  rideMinutes: number;
  durationMinutes: number;
  departureTime: string;
  arrivalTime: string;
  transfers: 0;
  sourceCheckedAt: string | null;
  lineSourceKind?: TransitSourceKind;
  lineManualQualityStatus?: ManualTransitQualityStatus | null;
  feedValidityState?: TransitFeedValidityState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalDateText(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.trim().length > 0);
}

function isOptionalIsoDay(value: unknown): value is string | null | undefined {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
  );
}

function isSourceKind(value: unknown): value is TransitSourceKind | undefined {
  return value === undefined || value === 'manual' || value === 'gtfs_emt';
}

function isManualQualityStatus(
  value: unknown,
): value is ManualTransitQualityStatus | null | undefined {
  return (
    value === undefined ||
    value === null ||
    value === 'provisional' ||
    value === 'confirmed'
  );
}

function compactDateToIso(compact: string): string {
  return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
}

function deriveServicePeriodFromServices(services: readonly TransitService[]): {
  declaredServiceStart: string | null;
  declaredServiceEnd: string | null;
} {
  if (services.length === 0) {
    return { declaredServiceStart: null, declaredServiceEnd: null };
  }
  let minStart = services[0]!.startDate;
  let maxEnd = services[0]!.endDate;
  for (const service of services) {
    if (service.startDate < minStart) minStart = service.startDate;
    if (service.endDate > maxEnd) maxEnd = service.endDate;
  }
  return {
    declaredServiceStart: compactDateToIso(minStart),
    declaredServiceEnd: compactDateToIso(maxEnd),
  };
}

function isCoordinates(value: unknown): value is PlaceCoordinates {
  return (
    isRecord(value) &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    Number(value.latitude) >= -90 &&
    Number(value.latitude) <= 90 &&
    Number(value.longitude) >= -180 &&
    Number(value.longitude) <= 180
  );
}

function isShape(value: unknown): value is readonly (readonly [number, number])[] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every(
      (coordinate) =>
        Array.isArray(coordinate) &&
        coordinate.length === 2 &&
        Number.isFinite(coordinate[0]) &&
        Number.isFinite(coordinate[1]) &&
        Math.abs(Number(coordinate[0])) <= 180 &&
        Math.abs(Number(coordinate[1])) <= 90,
    )
  );
}

export function parseTransitDataset(value: unknown): TransitDataset {
  if (
    !isRecord(value) ||
    !isRecord(value.source) ||
    typeof value.source.name !== 'string' ||
    value.source.name.trim().length === 0 ||
    typeof value.source.license !== 'string' ||
    value.source.license.trim().length === 0 ||
    typeof value.source.datasetUrl !== 'string' ||
    (value.source.downloadUrl !== undefined &&
      typeof value.source.downloadUrl !== 'string') ||
    typeof value.source.licenseUrl !== 'string' ||
    !isOptionalDateText(value.source.checkedAt) ||
    !isOptionalDateText(value.source.updatedAt) ||
    (value.source.lastImportedAt !== undefined &&
      !isOptionalDateText(value.source.lastImportedAt)) ||
    !isOptionalIsoDay(value.source.declaredServiceStart) ||
    !isOptionalIsoDay(value.source.declaredServiceEnd) ||
    (value.source.validityState !== undefined &&
      value.source.validityState !== 'valid' &&
      value.source.validityState !== 'outdated' &&
      value.source.validityState !== 'unknown') ||
    value.source.timeZone !== 'Europe/Madrid' ||
    (value.source.archiveSha256 !== null &&
      (typeof value.source.archiveSha256 !== 'string' ||
        !/^[a-f\d]{64}$/i.test(value.source.archiveSha256))) ||
    (value.source.campusBoundarySource !== undefined &&
      typeof value.source.campusBoundarySource !== 'string') ||
    (value.source.campusBoundaryLicense !== undefined &&
      typeof value.source.campusBoundaryLicense !== 'string') ||
    value.source.schedulesAreRealtime !== false ||
    !Array.isArray(value.services) ||
    !Array.isArray(value.serviceExceptions) ||
    !Array.isArray(value.lines) ||
    !Array.isArray(value.stops)
  ) {
    throw new Error('El conjunto de transporte no conserva una fuente válida.');
  }

  const services = value.services.map((item): TransitService => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.startDate !== 'string' ||
      !/^\d{8}$/.test(item.startDate) ||
      typeof item.endDate !== 'string' ||
      !/^\d{8}$/.test(item.endDate) ||
      !Array.isArray(item.weekdays) ||
      item.weekdays.length !== 7 ||
      !item.weekdays.every((day) => typeof day === 'boolean')
    ) {
      throw new Error('El calendario de transporte contiene un servicio inválido.');
    }
    return item as unknown as TransitService;
  });
  const serviceIds = new Set(services.map((service) => service.id));
  if (serviceIds.size !== services.length) {
    throw new Error('El calendario de transporte contiene servicios duplicados.');
  }

  const serviceExceptions = value.serviceExceptions.map(
    (item): TransitServiceException => {
      if (
        !isRecord(item) ||
        typeof item.serviceId !== 'string' ||
        item.serviceId.trim().length === 0 ||
        typeof item.date !== 'string' ||
        !/^\d{8}$/.test(item.date) ||
        typeof item.active !== 'boolean'
      ) {
        throw new Error('El calendario de transporte contiene una excepción inválida.');
      }
      return item as unknown as TransitServiceException;
    },
  );
  const knownServiceIds = new Set<string>([
    ...serviceIds,
    ...serviceExceptions.map((exception) => exception.serviceId),
  ]);

  const stops = value.stops.map((item): TransitStop => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.reference !== 'string' ||
      !isCoordinates(item.coordinates) ||
      typeof item.url !== 'string' ||
      !isSourceKind(item.sourceKind) ||
      !isManualQualityStatus(item.manualQualityStatus)
    ) {
      throw new Error('El conjunto de transporte contiene una parada inválida.');
    }
    return item as unknown as TransitStop;
  });
  const stopIds = new Set(stops.map((stop) => stop.id));
  if (stopIds.size !== stops.length) {
    throw new Error('El conjunto de transporte contiene paradas duplicadas.');
  }

  const lines = value.lines.map((item): TransitLine => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.reference !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.url !== 'string' ||
      typeof item.color !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(item.color) ||
      typeof item.textColor !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(item.textColor) ||
      !isSourceKind(item.sourceKind) ||
      !isManualQualityStatus(item.manualQualityStatus) ||
      !Array.isArray(item.stopIds) ||
      !item.stopIds.every((id) => typeof id === 'string' && stopIds.has(id)) ||
      !Array.isArray(item.patterns)
    ) {
      throw new Error('El conjunto de transporte contiene una línea inválida.');
    }

    const patterns = item.patterns.map((pattern): TransitPattern => {
      const patternStopCount = Array.isArray(pattern.stopIds)
        ? pattern.stopIds.length
        : 0;
      if (
        !isRecord(pattern) ||
        typeof pattern.id !== 'string' ||
        typeof pattern.directionId !== 'string' ||
        typeof pattern.headsign !== 'string' ||
        !Array.isArray(pattern.stopIds) ||
        pattern.stopIds.length === 0 ||
        !pattern.stopIds.every((id) => typeof id === 'string' && stopIds.has(id)) ||
        !Array.isArray(pattern.shapeDistances) ||
        pattern.shapeDistances.length !== pattern.stopIds.length ||
        !pattern.shapeDistances.every(
          (distance) =>
            distance === null ||
            (typeof distance === 'number' && Number.isFinite(distance)),
        ) ||
        !Array.isArray(pattern.shapes) ||
        !pattern.shapes.every(isShape) ||
        !Array.isArray(pattern.trips) ||
        !pattern.trips.every(
          (trip) =>
            isRecord(trip) &&
            typeof trip.serviceId === 'string' &&
            knownServiceIds.has(trip.serviceId) &&
            Array.isArray(trip.arrivals) &&
            Array.isArray(trip.departures) &&
            trip.arrivals.length === patternStopCount &&
            trip.departures.length === patternStopCount &&
            trip.arrivals.every(
              (time) => typeof time === 'number' && Number.isInteger(time) && time >= 0,
            ) &&
            trip.departures.every(
              (time) => typeof time === 'number' && Number.isInteger(time) && time >= 0,
            ),
        )
      ) {
        throw new Error(
          'El conjunto de transporte contiene un patrón de línea inválido.',
        );
      }
      return pattern as unknown as TransitPattern;
    });

    if (
      patterns.length === 0 ||
      new Set(patterns.map((pattern) => pattern.id)).size !== patterns.length
    ) {
      throw new Error(
        'El conjunto de transporte contiene patrones vacíos o duplicados.',
      );
    }
    return { ...(item as unknown as TransitLine), patterns };
  });
  if (new Set(lines.map((line) => line.id)).size !== lines.length) {
    throw new Error('El conjunto de transporte contiene líneas duplicadas.');
  }

  const hasDeclaredPeriodProp =
    'declaredServiceStart' in value.source || 'declaredServiceEnd' in value.source;
  const fallbackPeriod = hasDeclaredPeriodProp
    ? { declaredServiceStart: null, declaredServiceEnd: null }
    : deriveServicePeriodFromServices(services);
  const declaredServiceStart = hasDeclaredPeriodProp
    ? ((value.source.declaredServiceStart as string | null | undefined) ?? null)
    : fallbackPeriod.declaredServiceStart;
  const declaredServiceEnd = hasDeclaredPeriodProp
    ? ((value.source.declaredServiceEnd as string | null | undefined) ?? null)
    : fallbackPeriod.declaredServiceEnd;

  const normalizedSource: TransitDataset['source'] = {
    ...(value.source as unknown as TransitDataset['source']),
    declaredServiceStart,
    declaredServiceEnd,
    validityState:
      (value.source.validityState as TransitFeedValidityState | undefined) ??
      evaluateGtfsServiceValidity(declaredServiceStart, declaredServiceEnd),
  };

  return {
    source: normalizedSource,
    services,
    serviceExceptions,
    lines,
    stops,
  };
}

export const CAMPUS_TRANSIT = parseTransitDataset(transitData);

export function effectiveTransitValidityState(
  dataset: TransitDataset,
  now: Date = new Date(),
): TransitFeedValidityState {
  return evaluateGtfsServiceValidity(
    dataset.source.declaredServiceStart ?? null,
    dataset.source.declaredServiceEnd ?? null,
    now,
  );
}

export function formatTransitTimestampDate(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : 'No registrada';
}

export function formatTransitServicePeriod(source: TransitDataset['source']): string {
  if (source.declaredServiceStart && source.declaredServiceEnd) {
    return `${source.declaredServiceStart} a ${source.declaredServiceEnd}`;
  }
  return 'No declarado';
}

export function transitRecordProvenanceLabel(
  item: {
    sourceKind?: TransitSourceKind;
    manualQualityStatus?: ManualTransitQualityStatus | null;
  },
  dataset: TransitDataset = CAMPUS_TRANSIT,
): string {
  if (item.sourceKind === 'manual') {
    return item.manualQualityStatus === 'provisional'
      ? 'Registro manual · Provisional'
      : 'Registro manual · Confirmado';
  }
  return dataset.source.name;
}

export function getLineStops(
  line: TransitLine,
  stops: readonly TransitStop[],
  patternId?: string,
): readonly TransitStop[] {
  const pattern =
    line.patterns.find((candidate) => candidate.id === patternId) ?? line.patterns[0];
  if (!pattern) return [];
  const stopsById = new Map(stops.map((stop) => [stop.id, stop]));
  return pattern.stopIds.flatMap((id) => {
    const stop = stopsById.get(id);
    return stop ? [stop] : [];
  });
}

export function linesServingStop(
  stop: TransitStop,
  lines: readonly TransitLine[],
): readonly TransitLine[] {
  return lines.filter((line) => line.stopIds.includes(stop.id));
}

export function transitStopAsPlace(
  stop: TransitStop,
  dataset: TransitDataset = CAMPUS_TRANSIT,
  now: Date = new Date(),
): Place {
  const isManual = stop.sourceKind === 'manual';
  const validity = effectiveTransitValidityState(dataset, now);
  return {
    id: `emt-stop-${stop.id}`,
    name: stop.name,
    category: 'transport',
    coordinates: stop.coordinates,
    aliases: [stop.reference],
    isOutdated: !isManual && validity === 'outdated',
    source: {
      name: isManual
        ? stop.manualQualityStatus === 'provisional'
          ? 'Registro manual UniMovil (Provisional)'
          : 'Registro manual UniMovil (Confirmado)'
        : dataset.source.name,
      url: stop.url || (isManual ? '' : dataset.source.datasetUrl),
      license: isManual ? 'Gestión interna UniMovil' : dataset.source.license,
      checkedAt: formatTransitTimestampDate(dataset.source.checkedAt),
    },
  };
}

function dateKeyInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}${part('month')}${part('day')}`;
}

function shiftDateKey(key: string, amount: number): string {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(4, 6));
  const day = Number(key.slice(6, 8));
  const shifted = new Date(Date.UTC(year, month - 1, day + amount));
  return `${shifted.getUTCFullYear()}${String(shifted.getUTCMonth() + 1).padStart(2, '0')}${String(shifted.getUTCDate()).padStart(2, '0')}`;
}

function weekdayIndexForDateKey(key: string): number {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(4, 6));
  const day = Number(key.slice(6, 8));
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

function isServiceActiveOnDate(
  dataset: TransitDataset,
  serviceId: string,
  dateKey: string,
): boolean {
  const exception = dataset.serviceExceptions.find(
    (item) => item.serviceId === serviceId && item.date === dateKey,
  );
  if (exception) return exception.active;

  const service = dataset.services.find((item) => item.id === serviceId);
  if (!service || dateKey < service.startDate || dateKey > service.endDate)
    return false;
  return service.weekdays[weekdayIndexForDateKey(dateKey)] ?? false;
}

function currentSecondsInTimeZone(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: string) =>
    Number(parts.find((item) => item.type === type)?.value ?? 0);
  return part('hour') * 3600 + part('minute') * 60 + part('second');
}

function formatScheduledSeconds(seconds: number): string {
  const dayOffset = Math.floor(seconds / 86_400);
  const localSeconds = seconds % 86_400;
  const hours = Math.floor(localSeconds / 3600);
  const minutes = Math.floor((localSeconds % 3600) / 60);
  const time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  return dayOffset > 0 ? `${time} (+${dayOffset} día)` : time;
}

export function upcomingDeparturesForStop(
  stopId: string,
  now: Date = new Date(),
  dataset: TransitDataset = CAMPUS_TRANSIT,
  limit = 3,
  lineId?: string | null,
): readonly ScheduledDeparture[] {
  const today = dateKeyInTimeZone(now, dataset.source.timeZone);
  const nowSeconds = currentSecondsInTimeZone(now, dataset.source.timeZone);
  const serviceDateOffsets = [-1, 0, 1] as const;
  const candidates: (ScheduledDeparture & { deltaSeconds: number })[] = [];

  for (const serviceDateOffset of serviceDateOffsets) {
    const serviceDate = shiftDateKey(today, serviceDateOffset);
    for (const line of dataset.lines) {
      if (lineId && line.id !== lineId) continue;
      for (const pattern of line.patterns) {
        const stopIndex = pattern.stopIds.indexOf(stopId);
        if (stopIndex < 0) continue;
        for (const trip of pattern.trips) {
          if (!isServiceActiveOnDate(dataset, trip.serviceId, serviceDate)) continue;
          const scheduledSeconds = trip.departures[stopIndex];
          if (scheduledSeconds === undefined) continue;
          if (serviceDateOffset < 0 && scheduledSeconds < 86_400) continue;
          const secondsToday = scheduledSeconds + serviceDateOffset * 86_400;
          const deltaSeconds = secondsToday - nowSeconds;
          if (deltaSeconds < 0 || deltaSeconds > 86_400) continue;
          candidates.push({
            lineId: line.id,
            lineReference: line.reference,
            headsign: pattern.headsign,
            scheduledTime: formatScheduledSeconds(secondsToday),
            minutesUntil: Math.ceil(deltaSeconds / 60),
            serviceDate,
            deltaSeconds,
          });
        }
      }
    }
  }

  const seen = new Set<string>();
  return candidates
    .sort((first, second) => first.deltaSeconds - second.deltaSeconds)
    .filter((candidate) => {
      const key = `${candidate.lineId}:${candidate.scheduledTime}:${candidate.headsign}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(({ deltaSeconds: _deltaSeconds, ...candidate }) => candidate);
}

function straightLineDistance(
  first: PlaceCoordinates,
  second: PlaceCoordinates,
): number {
  const radius = 6_371_000;
  const radians = Math.PI / 180;
  const latitudeDelta = (second.latitude - first.latitude) * radians;
  const longitudeDelta = (second.longitude - first.longitude) * radians;
  const latitude1 = first.latitude * radians;
  const latitude2 = second.latitude * radians;
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

interface WalkingStopCandidate {
  stop: TransitStop;
  route: WalkingRoute;
  distanceMeters: number;
  durationSeconds: number;
}

function slicePatternRideSegments(
  pattern: TransitPattern,
  originStop: TransitStop,
  destinationStop: TransitStop,
): readonly (readonly PlaceCoordinates[])[] {
  const sqDist = (pt: readonly [number, number], coord: PlaceCoordinates) =>
    (pt[1] - coord.latitude) ** 2 + (pt[0] - coord.longitude) ** 2;

  let startSeg = -1;
  let startPt = -1;
  let bestStartDist = Number.POSITIVE_INFINITY;
  for (let segIdx = 0; segIdx < pattern.shapes.length; segIdx += 1) {
    const shape = pattern.shapes[segIdx]!;
    for (let ptIdx = 0; ptIdx < shape.length; ptIdx += 1) {
      const dist = sqDist(shape[ptIdx]!, originStop.coordinates);
      if (dist < bestStartDist) {
        bestStartDist = dist;
        startSeg = segIdx;
        startPt = ptIdx;
      }
    }
  }
  if (startSeg < 0 || startPt < 0) {
    return [[originStop.coordinates, destinationStop.coordinates]];
  }

  let endSeg = startSeg;
  let endPt = startPt;
  let bestEndDist = Number.POSITIVE_INFINITY;
  for (let segIdx = startSeg; segIdx < pattern.shapes.length; segIdx += 1) {
    const shape = pattern.shapes[segIdx]!;
    const firstIdx = segIdx === startSeg ? startPt : 0;
    for (let ptIdx = firstIdx; ptIdx < shape.length; ptIdx += 1) {
      const dist = sqDist(shape[ptIdx]!, destinationStop.coordinates);
      if (dist < bestEndDist) {
        bestEndDist = dist;
        endSeg = segIdx;
        endPt = ptIdx;
      }
    }
  }

  const segments: PlaceCoordinates[][] = [];
  for (let segIdx = startSeg; segIdx <= endSeg; segIdx += 1) {
    const shape = pattern.shapes[segIdx]!;
    const from = segIdx === startSeg ? startPt : 0;
    const to = segIdx === endSeg ? endPt : shape.length - 1;
    if (to < from) continue;
    const sliced = shape.slice(from, to + 1).map(([longitude, latitude]) => ({
      latitude,
      longitude,
    }));
    if (sliced.length >= 2) {
      segments.push(sliced);
    }
  }

  return segments.length > 0
    ? segments
    : [[originStop.coordinates, destinationStop.coordinates]];
}

const MAX_TRANSIT_WAIT_SECONDS = 60 * 60;
const MAX_TRANSIT_TOTAL_SECONDS = 90 * 60;
const MAX_STOP_WALK_STRAIGHT_LINE_METERS = 900;
const PRIMARY_NEARBY_STOP_LIMIT = 14;

function stopsWithinWalkRadius(
  coordinate: PlaceCoordinates,
  dataset: TransitDataset,
): readonly { stop: TransitStop; straightLineSeconds: number }[] {
  return dataset.stops
    .map((stop) => {
      const distance = straightLineDistance(coordinate, stop.coordinates);
      return {
        stop,
        distance,
        straightLineSeconds: distance / 1.2,
      };
    })
    .filter(({ distance }) => distance <= MAX_STOP_WALK_STRAIGHT_LINE_METERS)
    .sort((first, second) => first.distance - second.distance)
    .map(({ stop, straightLineSeconds }) => ({ stop, straightLineSeconds }));
}

function buildWalkingStopCandidate(
  coordinate: PlaceCoordinates,
  stop: TransitStop,
  direction: 'to-stop' | 'from-stop',
): WalkingStopCandidate | null {
  const result =
    direction === 'to-stop'
      ? calculateWalkingRoute(coordinate, stop.coordinates, CAMPUS_ROUTING_NETWORK)
      : calculateWalkingRoute(stop.coordinates, coordinate, CAMPUS_ROUTING_NETWORK);
  if (result.status !== 'found') return null;
  const route = result.route;
  const snapDistance =
    route.originSnapDistanceMeters + route.destinationSnapDistanceMeters;
  const distanceMeters = route.distanceMeters + snapDistance;
  return {
    stop,
    route,
    distanceMeters,
    durationSeconds: distanceMeters / 1.2,
  };
}

interface TransitRouteCandidate {
  route: TransitRoute;
  arrivalDeltaSeconds: number;
}

function searchTransitCandidates(
  originStops: ReadonlyMap<string, { stop: TransitStop; straightLineSeconds: number }>,
  destinationStops: ReadonlyMap<
    string,
    { stop: TransitStop; straightLineSeconds: number }
  >,
  getOriginCandidate: (stop: TransitStop) => WalkingStopCandidate | null,
  getDestinationCandidate: (stop: TransitStop) => WalkingStopCandidate | null,
  destination: PlaceCoordinates,
  now: Date,
  dataset: TransitDataset,
): TransitRoute | null {
  const today = dateKeyInTimeZone(now, dataset.source.timeZone);
  const nowSeconds = currentSecondsInTimeZone(now, dataset.source.timeZone);
  const candidates: TransitRouteCandidate[] = [];

  for (const serviceDateOffset of [-1, 0, 1]) {
    const serviceDate = shiftDateKey(today, serviceDateOffset);
    for (const line of dataset.lines) {
      for (const pattern of line.patterns) {
        const hasDestinationStop = pattern.stopIds.some((stopId) =>
          destinationStops.has(stopId),
        );
        if (!hasDestinationStop) continue;

        for (const [originIndex, originStopId] of pattern.stopIds.entries()) {
          const originEntry = originStops.get(originStopId);
          if (!originEntry) continue;
          const originStop = originEntry.stop;

          for (
            let destinationIndex = originIndex + 1;
            destinationIndex < pattern.stopIds.length;
            destinationIndex += 1
          ) {
            const destinationStopId = pattern.stopIds[destinationIndex];
            if (!destinationStopId) continue;
            const destinationEntry = destinationStops.get(destinationStopId);
            if (!destinationEntry) continue;
            const destinationStop = destinationEntry.stop;
            // Skip backwards or net-detour rides where alighting is not closer to destination than boarding.
            if (
              straightLineDistance(destinationStop.coordinates, destination) >=
              straightLineDistance(originStop.coordinates, destination)
            ) {
              continue;
            }

            let originCandidate: WalkingStopCandidate | null | undefined;
            let destinationCandidate: WalkingStopCandidate | null | undefined;

            for (const trip of pattern.trips) {
              if (!isServiceActiveOnDate(dataset, trip.serviceId, serviceDate))
                continue;
              const departureSeconds = trip.departures[originIndex];
              const arrivalSeconds = trip.arrivals[destinationIndex];
              if (departureSeconds === undefined || arrivalSeconds === undefined)
                continue;
              const departureDeltaSeconds =
                departureSeconds + serviceDateOffset * 86_400 - nowSeconds;
              if (departureDeltaSeconds < originEntry.straightLineSeconds) continue;
              const arrivalDeltaSeconds =
                arrivalSeconds + serviceDateOffset * 86_400 - nowSeconds;
              if (
                arrivalDeltaSeconds + destinationEntry.straightLineSeconds <= 0 ||
                arrivalDeltaSeconds + destinationEntry.straightLineSeconds >
                  MAX_TRANSIT_TOTAL_SECONDS
              ) {
                continue;
              }

              if (originCandidate === undefined) {
                originCandidate = getOriginCandidate(originStop);
              }
              if (!originCandidate) break;
              if (destinationCandidate === undefined) {
                destinationCandidate = getDestinationCandidate(destinationStop);
              }
              if (!destinationCandidate) break;

              const boardingBufferSeconds = originCandidate.durationSeconds;
              if (departureDeltaSeconds < boardingBufferSeconds) continue;
              const totalSeconds =
                arrivalDeltaSeconds + destinationCandidate.durationSeconds;
              const waitSeconds = departureDeltaSeconds - boardingBufferSeconds;
              if (
                totalSeconds <= 0 ||
                totalSeconds > MAX_TRANSIT_TOTAL_SECONDS ||
                waitSeconds > MAX_TRANSIT_WAIT_SECONDS
              ) {
                continue;
              }

              const distanceToIndex = pattern.shapeDistances[originIndex];
              const distanceFromIndex = pattern.shapeDistances[destinationIndex];
              const transitDistanceMeters =
                distanceToIndex !== null &&
                distanceToIndex !== undefined &&
                distanceFromIndex !== null &&
                distanceFromIndex !== undefined &&
                distanceFromIndex >= distanceToIndex
                  ? distanceFromIndex - distanceToIndex
                  : straightLineDistance(
                      originCandidate.stop.coordinates,
                      destinationCandidate.stop.coordinates,
                    );
              const totalWalkingDistanceMeters =
                originCandidate.distanceMeters + destinationCandidate.distanceMeters;
              const rideSeconds = arrivalSeconds - departureSeconds;
              candidates.push({
                route: {
                  lineId: line.id,
                  lineReference: line.reference,
                  lineColor: line.color,
                  headsign: pattern.headsign,
                  originStop: originCandidate.stop,
                  destinationStop: destinationCandidate.stop,
                  walkingToStop: originCandidate.route,
                  walkingFromStop: destinationCandidate.route,
                  rideSegments: slicePatternRideSegments(
                    pattern,
                    originCandidate.stop,
                    destinationCandidate.stop,
                  ),
                  walkingToStopDistanceMeters: originCandidate.distanceMeters,
                  walkingFromStopDistanceMeters: destinationCandidate.distanceMeters,
                  walkingDistanceMeters: totalWalkingDistanceMeters,
                  transitDistanceMeters,
                  totalDistanceMeters:
                    originCandidate.distanceMeters +
                    transitDistanceMeters +
                    destinationCandidate.distanceMeters,
                  waitMinutes: Math.ceil(Math.max(0, waitSeconds) / 60),
                  rideMinutes: Math.ceil(rideSeconds / 60),
                  durationMinutes: Math.ceil(totalSeconds / 60),
                  departureTime: formatScheduledSeconds(
                    departureSeconds + serviceDateOffset * 86_400,
                  ),
                  arrivalTime: formatScheduledSeconds(
                    arrivalSeconds + serviceDateOffset * 86_400,
                  ),
                  transfers: 0,
                  sourceCheckedAt: dataset.source.checkedAt,
                  lineSourceKind: line.sourceKind,
                  lineManualQualityStatus: line.manualQualityStatus,
                  feedValidityState: effectiveTransitValidityState(dataset, now),
                },
                arrivalDeltaSeconds: totalSeconds,
              });
            }
          }
        }
      }
    }
  }

  candidates.sort(
    (first, second) => first.arrivalDeltaSeconds - second.arrivalDeltaSeconds,
  );
  return candidates[0]?.route ?? null;
}

/** Finds the fastest scheduled one-line bus journey with walkable campus access legs. */
export function calculateTransitRoute(
  origin: PlaceCoordinates,
  destination: PlaceCoordinates,
  now: Date = new Date(),
  dataset: TransitDataset = CAMPUS_TRANSIT,
): TransitRoute | null {
  const allOriginStops = stopsWithinWalkRadius(origin, dataset);
  const allDestinationStops = stopsWithinWalkRadius(destination, dataset);
  if (allOriginStops.length === 0 || allDestinationStops.length === 0) return null;

  const originWalkCache = new Map<string, WalkingStopCandidate | null>();
  const destinationWalkCache = new Map<string, WalkingStopCandidate | null>();
  const getOriginCandidate = (stop: TransitStop): WalkingStopCandidate | null => {
    if (!originWalkCache.has(stop.id)) {
      originWalkCache.set(stop.id, buildWalkingStopCandidate(origin, stop, 'to-stop'));
    }
    return originWalkCache.get(stop.id) ?? null;
  };
  const getDestinationCandidate = (stop: TransitStop): WalkingStopCandidate | null => {
    if (!destinationWalkCache.has(stop.id)) {
      destinationWalkCache.set(
        stop.id,
        buildWalkingStopCandidate(destination, stop, 'from-stop'),
      );
    }
    return destinationWalkCache.get(stop.id) ?? null;
  };

  // Prefer the closest stops first so extra walking only happens when no closer option exists.
  const primaryRoute = searchTransitCandidates(
    new Map(
      allOriginStops
        .slice(0, PRIMARY_NEARBY_STOP_LIMIT)
        .map((entry) => [entry.stop.id, entry]),
    ),
    new Map(
      allDestinationStops
        .slice(0, PRIMARY_NEARBY_STOP_LIMIT)
        .map((entry) => [entry.stop.id, entry]),
    ),
    getOriginCandidate,
    getDestinationCandidate,
    destination,
    now,
    dataset,
  );
  if (primaryRoute) return primaryRoute;

  if (
    allOriginStops.length <= PRIMARY_NEARBY_STOP_LIMIT &&
    allDestinationStops.length <= PRIMARY_NEARBY_STOP_LIMIT
  ) {
    return null;
  }

  return searchTransitCandidates(
    new Map(allOriginStops.map((entry) => [entry.stop.id, entry])),
    new Map(allDestinationStops.map((entry) => [entry.stop.id, entry])),
    getOriginCandidate,
    getDestinationCandidate,
    destination,
    now,
    dataset,
  );
}
