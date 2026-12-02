import {
  evaluateGtfsServiceValidity,
  GTFS_MAX_ISSUES_REPORTED,
  isWithinCampusCoverage,
  isValidIsoCalendarDate,
  parseGtfsTimeSeconds,
  type GtfsIssueCategory,
  type GtfsIssueSeverity,
  type GtfsValidationIssue,
  type TransitFeedValidityState,
} from '@unimovil/contracts';
import {
  extractGtfsTextEntries,
  GtfsArchiveError,
  parseGtfsCsv,
  type ParsedCsvFile,
} from './gtfs-zip';

export interface StagedTransitStop {
  externalStopId: string;
  name: string;
  reference: string;
  coordinates: { latitude: number; longitude: number };
  sourceUrl: string | null;
}

export interface StagedTransitService {
  id: string;
  startDate: string;
  endDate: string;
  weekdays: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

export interface StagedTransitServiceException {
  serviceId: string;
  date: string;
  active: boolean;
}

export interface StagedTransitTripSchedule {
  serviceId: string;
  arrivals: number[];
  departures: number[];
}

export interface StagedTransitPattern {
  id: string;
  directionId: string;
  headsign: string;
  stopIds: string[];
  shapeDistances: (number | null)[];
  shapes: [number, number][][];
  trips: StagedTransitTripSchedule[];
}

export interface StagedTransitLine {
  externalLineId: string;
  reference: string;
  name: string;
  color: string;
  textColor: string;
  sourceUrl: string | null;
  stopIds: string[];
  patterns: StagedTransitPattern[];
}

export interface StagedTransitSnapshot {
  declaredServiceStart: string | null;
  declaredServiceEnd: string | null;
  validityState: TransitFeedValidityState;
  services: StagedTransitService[];
  serviceExceptions: StagedTransitServiceException[];
  stops: StagedTransitStop[];
  lines: StagedTransitLine[];
  patternsCount: number;
  tripsCount: number;
}

export interface GtfsValidationOutcome {
  blockingCount: number;
  warningCount: number;
  issues: GtfsValidationIssue[];
  declaredServiceStart: string | null;
  declaredServiceEnd: string | null;
  validityState: TransitFeedValidityState;
  staged: StagedTransitSnapshot | null;
}

const HEX_WITHOUT_HASH = /^[0-9A-Fa-f]{6}$/;

function compactGtfsDateToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{8}$/.test(trimmed)) return null;
  const iso = `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  return isValidIsoCalendarDate(iso) ? iso : null;
}

class IssueCollector {
  readonly issues: GtfsValidationIssue[] = [];
  blockingCount = 0;
  warningCount = 0;

  add(params: {
    severity: GtfsIssueSeverity;
    category: GtfsIssueCategory;
    file: string;
    row?: number | null;
    field?: string | null;
    code: string;
    message: string;
  }): void {
    if (params.severity === 'blocking') this.blockingCount += 1;
    else this.warningCount += 1;

    if (this.issues.length < GTFS_MAX_ISSUES_REPORTED) {
      this.issues.push({
        severity: params.severity,
        category: params.category,
        file: params.file,
        row: params.row ?? null,
        field: params.field ?? null,
        code: params.code,
        message: params.message,
      });
    }
  }
}

function checkRequiredColumns(
  parsed: ParsedCsvFile,
  file: string,
  requiredColumns: readonly string[],
  collector: IssueCollector,
): boolean {
  if (parsed.headers.length === 0) {
    collector.add({
      severity: 'blocking',
      category: 'format',
      file,
      row: 1,
      code: 'EMPTY_CSV_FILE',
      message: `El archivo ${file} está vacío o no contiene cabecera.`,
    });
    return false;
  }

  let ok = true;
  const headerSet = new Set(parsed.headers);
  for (const column of requiredColumns) {
    if (!headerSet.has(column)) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file,
        row: 1,
        field: column,
        code: 'MISSING_REQUIRED_COLUMN',
        message: `Falta la columna obligatoria «${column}» en ${file}.`,
      });
      ok = false;
    }
  }

  for (const badRow of parsed.columnMismatchRows) {
    collector.add({
      severity: 'blocking',
      category: 'format',
      file,
      row: badRow,
      code: 'COLUMN_COUNT_MISMATCH',
      message: `La fila ${badRow} de ${file} no coincide con el número de columnas de la cabecera.`,
    });
    ok = false;
  }

  return ok;
}

function normalizeRouteColor(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim().replace(/^#/, '');
  return HEX_WITHOUT_HASH.test(trimmed) ? `#${trimmed.toUpperCase()}` : fallback;
}

function clipShapesToCampus(
  parsedShapes: ParsedCsvFile | null,
  neededShapeIds: ReadonlySet<string>,
  collector: IssueCollector,
): Map<string, [number, number][][]> {
  const result = new Map<string, [number, number][][]>();
  if (!parsedShapes || neededShapeIds.size === 0) return result;
  const ok = checkRequiredColumns(
    parsedShapes,
    'shapes.txt',
    ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence'],
    collector,
  );
  if (!ok) return result;

  const grouped = new Map<string, Array<{ seq: number; lat: number; lon: number }>>();

  for (const row of parsedShapes.rows) {
    const shapeId = row.values.shape_id ?? '';
    if (!neededShapeIds.has(shapeId)) continue;
    const lat = Number(row.values.shape_pt_lat);
    const lon = Number(row.values.shape_pt_lon);
    const seq = Number(row.values.shape_pt_sequence);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180 ||
      !Number.isInteger(seq)
    ) {
      collector.add({
        severity: 'blocking',
        category: 'format',
        file: 'shapes.txt',
        row: row.rowNumber,
        field: 'shape_pt_lat',
        code: 'INVALID_SHAPE_POINT',
        message: `Coordenada o secuencia de trazado inválida en la fila ${row.rowNumber} de shapes.txt.`,
      });
      continue;
    }
    const list = grouped.get(shapeId) ?? [];
    list.push({ seq, lat, lon });
    grouped.set(shapeId, list);
  }

  for (const [shapeId, points] of grouped.entries()) {
    points.sort((a, b) => a.seq - b.seq);
    const segments: [number, number][][] = [];
    let currentSegment: [number, number][] = [];
    for (const point of points) {
      if (isWithinCampusCoverage({ latitude: point.lat, longitude: point.lon })) {
        currentSegment.push([point.lon, point.lat]);
      } else if (currentSegment.length >= 2) {
        segments.push(currentSegment);
        currentSegment = [];
      } else {
        currentSegment = [];
      }
    }
    if (currentSegment.length >= 2) {
      segments.push(currentSegment);
    }
    result.set(shapeId, segments);
  }

  return result;
}

/**
 * Validates an uploaded EMT GTFS ZIP archive and builds a normalized campus-scoped snapshot
 * when there are zero blocking errors.
 */
export function validateAndStageGtfsArchive(
  buffer: Buffer,
  now: Date = new Date(),
): GtfsValidationOutcome {
  const collector = new IssueCollector();
  let entries: Map<string, string>;

  try {
    entries = extractGtfsTextEntries(buffer);
  } catch (error) {
    const message =
      error instanceof GtfsArchiveError
        ? error.message
        : 'El archivo cargado no es un ZIP válido.';
    const file = error instanceof GtfsArchiveError ? error.file : 'archivo.zip';
    const code = error instanceof GtfsArchiveError ? error.code : 'INVALID_ZIP';
    collector.add({
      severity: 'blocking',
      category: 'archive',
      file,
      code,
      message,
    });
    return {
      blockingCount: collector.blockingCount,
      warningCount: collector.warningCount,
      issues: collector.issues,
      declaredServiceStart: null,
      declaredServiceEnd: null,
      validityState: 'unknown',
      staged: null,
    };
  }

  for (const requiredFile of [
    'stops.txt',
    'routes.txt',
    'trips.txt',
    'stop_times.txt',
  ]) {
    if (!entries.has(requiredFile)) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file: requiredFile,
        code: 'MISSING_REQUIRED_FILE',
        message: `Falta el archivo obligatorio «${requiredFile}» dentro del paquete GTFS.`,
      });
    }
  }

  const hasCalendar = entries.has('calendar.txt');
  const hasCalendarDates = entries.has('calendar_dates.txt');
  if (!hasCalendar && !hasCalendarDates) {
    collector.add({
      severity: 'blocking',
      category: 'schema',
      file: 'calendar.txt',
      code: 'MISSING_CALENDAR_FILES',
      message:
        'El paquete GTFS debe incluir al menos calendar.txt o calendar_dates.txt.',
    });
  }

  if (collector.blockingCount > 0) {
    return {
      blockingCount: collector.blockingCount,
      warningCount: collector.warningCount,
      issues: collector.issues,
      declaredServiceStart: null,
      declaredServiceEnd: null,
      validityState: 'unknown',
      staged: null,
    };
  }

  const parsedStops = parseGtfsCsv(entries.get('stops.txt')!);
  const parsedRoutes = parseGtfsCsv(entries.get('routes.txt')!);
  const parsedTrips = parseGtfsCsv(entries.get('trips.txt')!);
  const parsedStopTimes = parseGtfsCsv(entries.get('stop_times.txt')!);
  const parsedCalendar = hasCalendar
    ? parseGtfsCsv(entries.get('calendar.txt')!)
    : null;
  const parsedCalendarDates = hasCalendarDates
    ? parseGtfsCsv(entries.get('calendar_dates.txt')!)
    : null;
  const parsedFeedInfo = entries.has('feed_info.txt')
    ? parseGtfsCsv(entries.get('feed_info.txt')!)
    : null;
  const parsedShapes = entries.has('shapes.txt')
    ? parseGtfsCsv(entries.get('shapes.txt')!)
    : null;

  checkRequiredColumns(
    parsedStops,
    'stops.txt',
    ['stop_id', 'stop_name', 'stop_lat', 'stop_lon'],
    collector,
  );
  checkRequiredColumns(parsedRoutes, 'routes.txt', ['route_id'], collector);
  checkRequiredColumns(
    parsedTrips,
    'trips.txt',
    ['route_id', 'service_id', 'trip_id'],
    collector,
  );
  checkRequiredColumns(
    parsedStopTimes,
    'stop_times.txt',
    ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
    collector,
  );
  if (parsedCalendar) {
    checkRequiredColumns(
      parsedCalendar,
      'calendar.txt',
      [
        'service_id',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
        'sunday',
        'start_date',
        'end_date',
      ],
      collector,
    );
  }
  if (parsedCalendarDates) {
    checkRequiredColumns(
      parsedCalendarDates,
      'calendar_dates.txt',
      ['service_id', 'date', 'exception_type'],
      collector,
    );
  }

  const stopsById = new Map<string, StagedTransitStop & { withinCampus: boolean }>();
  for (const row of parsedStops.rows) {
    const stopId = row.values.stop_id ?? '';
    const stopName = row.values.stop_name ?? '';
    const lat = Number(row.values.stop_lat);
    const lon = Number(row.values.stop_lon);

    if (!stopId) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file: 'stops.txt',
        row: row.rowNumber,
        field: 'stop_id',
        code: 'MISSING_STOP_ID',
        message: `Falta stop_id en la fila ${row.rowNumber} de stops.txt.`,
      });
      continue;
    }
    if (stopsById.has(stopId)) {
      collector.add({
        severity: 'blocking',
        category: 'duplicate_id',
        file: 'stops.txt',
        row: row.rowNumber,
        field: 'stop_id',
        code: 'DUPLICATE_STOP_ID',
        message: `stop_id duplicado («${stopId}») en la fila ${row.rowNumber} de stops.txt.`,
      });
      continue;
    }
    if (!stopName) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file: 'stops.txt',
        row: row.rowNumber,
        field: 'stop_name',
        code: 'MISSING_STOP_NAME',
        message: `Falta stop_name en la parada «${stopId}».`,
      });
    }
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      collector.add({
        severity: 'blocking',
        category: 'format',
        file: 'stops.txt',
        row: row.rowNumber,
        field: 'stop_lat',
        code: 'INVALID_STOP_COORDINATES',
        message: `Coordenadas geográficas inválidas para la parada «${stopId}» en la fila ${row.rowNumber}.`,
      });
      continue;
    }

    stopsById.set(stopId, {
      externalStopId: stopId,
      name: stopName,
      reference: (row.values.stop_code || stopId).slice(0, 32),
      coordinates: { latitude: lat, longitude: lon },
      sourceUrl: row.values.stop_url || null,
      withinCampus: isWithinCampusCoverage({ latitude: lat, longitude: lon }),
    });
  }

  const routesById = new Map<
    string,
    {
      externalLineId: string;
      reference: string;
      name: string;
      color: string;
      textColor: string;
      sourceUrl: string | null;
    }
  >();
  for (const row of parsedRoutes.rows) {
    const routeId = row.values.route_id ?? '';
    const shortName = row.values.route_short_name ?? '';
    const longName = row.values.route_long_name ?? '';

    if (!routeId) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file: 'routes.txt',
        row: row.rowNumber,
        field: 'route_id',
        code: 'MISSING_ROUTE_ID',
        message: `Falta route_id en la fila ${row.rowNumber} de routes.txt.`,
      });
      continue;
    }
    if (routesById.has(routeId)) {
      collector.add({
        severity: 'blocking',
        category: 'duplicate_id',
        file: 'routes.txt',
        row: row.rowNumber,
        field: 'route_id',
        code: 'DUPLICATE_ROUTE_ID',
        message: `route_id duplicado («${routeId}») en la fila ${row.rowNumber} de routes.txt.`,
      });
      continue;
    }
    if (!shortName && !longName) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file: 'routes.txt',
        row: row.rowNumber,
        field: 'route_short_name',
        code: 'MISSING_ROUTE_NAME',
        message: `La línea «${routeId}» debe indicar route_short_name o route_long_name.`,
      });
      continue;
    }

    routesById.set(routeId, {
      externalLineId: routeId,
      reference: (shortName || routeId).slice(0, 32),
      name: (longName || shortName).slice(0, 140),
      color: normalizeRouteColor(row.values.route_color, '#163C6B'),
      textColor: normalizeRouteColor(row.values.route_text_color, '#FFFFFF'),
      sourceUrl: row.values.route_url || null,
    });
  }

  const services: StagedTransitService[] = [];
  const declaredServiceIds = new Set<string>();
  const serviceStartDates: string[] = [];
  const serviceEndDates: string[] = [];

  if (parsedCalendar) {
    const seenCalendarIds = new Set<string>();
    for (const row of parsedCalendar.rows) {
      const serviceId = row.values.service_id ?? '';
      if (!serviceId) {
        collector.add({
          severity: 'blocking',
          category: 'schema',
          file: 'calendar.txt',
          row: row.rowNumber,
          field: 'service_id',
          code: 'MISSING_SERVICE_ID',
          message: `Falta service_id en la fila ${row.rowNumber} de calendar.txt.`,
        });
        continue;
      }
      if (seenCalendarIds.has(serviceId)) {
        collector.add({
          severity: 'blocking',
          category: 'duplicate_id',
          file: 'calendar.txt',
          row: row.rowNumber,
          field: 'service_id',
          code: 'DUPLICATE_SERVICE_ID',
          message: `service_id duplicado («${serviceId}») en calendar.txt.`,
        });
        continue;
      }
      seenCalendarIds.add(serviceId);
      declaredServiceIds.add(serviceId);

      const startIso = compactGtfsDateToIso(row.values.start_date ?? '');
      const endIso = compactGtfsDateToIso(row.values.end_date ?? '');
      if (!startIso || !endIso) {
        collector.add({
          severity: 'blocking',
          category: 'date_range',
          file: 'calendar.txt',
          row: row.rowNumber,
          field: !startIso ? 'start_date' : 'end_date',
          code: 'INVALID_SERVICE_DATE',
          message: `Fecha de calendario inválida (esperado AAAAMMDD) para el servicio «${serviceId}».`,
        });
        continue;
      }
      if (startIso > endIso) {
        collector.add({
          severity: 'blocking',
          category: 'date_range',
          file: 'calendar.txt',
          row: row.rowNumber,
          field: 'end_date',
          code: 'INVERTED_SERVICE_DATE_RANGE',
          message: `El rango start_date..end_date del servicio «${serviceId}» está invertido.`,
        });
        continue;
      }

      const weekdayKeys = [
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
        'sunday',
      ] as const;
      const weekdays = weekdayKeys.map((key) => row.values[key] === '1') as [
        boolean,
        boolean,
        boolean,
        boolean,
        boolean,
        boolean,
        boolean,
      ];
      for (const key of weekdayKeys) {
        const val = row.values[key];
        if (val !== '0' && val !== '1') {
          collector.add({
            severity: 'blocking',
            category: 'format',
            file: 'calendar.txt',
            row: row.rowNumber,
            field: key,
            code: 'INVALID_WEEKDAY_FLAG',
            message: `Valor inválido en columna «${key}» para «${serviceId}» (esperado 0 o 1).`,
          });
        }
      }

      serviceStartDates.push(startIso);
      serviceEndDates.push(endIso);
      services.push({
        id: serviceId,
        startDate: row.values.start_date!.trim(),
        endDate: row.values.end_date!.trim(),
        weekdays,
      });
    }
  }

  const serviceExceptions: StagedTransitServiceException[] = [];
  if (parsedCalendarDates) {
    for (const row of parsedCalendarDates.rows) {
      const serviceId = row.values.service_id ?? '';
      const dateIso = compactGtfsDateToIso(row.values.date ?? '');
      const exceptionType = row.values.exception_type ?? '';
      if (!serviceId) {
        collector.add({
          severity: 'blocking',
          category: 'schema',
          file: 'calendar_dates.txt',
          row: row.rowNumber,
          field: 'service_id',
          code: 'MISSING_SERVICE_ID',
          message: `Falta service_id en la fila ${row.rowNumber} de calendar_dates.txt.`,
        });
        continue;
      }
      if (!dateIso) {
        collector.add({
          severity: 'blocking',
          category: 'date_range',
          file: 'calendar_dates.txt',
          row: row.rowNumber,
          field: 'date',
          code: 'INVALID_EXCEPTION_DATE',
          message: `Fecha de excepción inválida en la fila ${row.rowNumber} de calendar_dates.txt.`,
        });
        continue;
      }
      if (exceptionType !== '1' && exceptionType !== '2') {
        collector.add({
          severity: 'blocking',
          category: 'format',
          file: 'calendar_dates.txt',
          row: row.rowNumber,
          field: 'exception_type',
          code: 'INVALID_EXCEPTION_TYPE',
          message: `exception_type inválido («${exceptionType}») en calendar_dates.txt (solo 1 o 2).`,
        });
        continue;
      }
      declaredServiceIds.add(serviceId);
      serviceExceptions.push({
        serviceId,
        date: row.values.date!.trim(),
        active: exceptionType === '1',
      });
    }
  }

  let feedStartIso: string | null = null;
  let feedEndIso: string | null = null;
  if (parsedFeedInfo && parsedFeedInfo.rows.length > 0) {
    const feedRow = parsedFeedInfo.rows[0]!;
    if (feedRow.values.feed_start_date) {
      feedStartIso = compactGtfsDateToIso(feedRow.values.feed_start_date);
      if (!feedStartIso) {
        collector.add({
          severity: 'blocking',
          category: 'date_range',
          file: 'feed_info.txt',
          row: feedRow.rowNumber,
          field: 'feed_start_date',
          code: 'INVALID_FEED_START_DATE',
          message: 'feed_start_date no tiene formato AAAAMMDD válido.',
        });
      }
    }
    if (feedRow.values.feed_end_date) {
      feedEndIso = compactGtfsDateToIso(feedRow.values.feed_end_date);
      if (!feedEndIso) {
        collector.add({
          severity: 'blocking',
          category: 'date_range',
          file: 'feed_info.txt',
          row: feedRow.rowNumber,
          field: 'feed_end_date',
          code: 'INVALID_FEED_END_DATE',
          message: 'feed_end_date no tiene formato AAAAMMDD válido.',
        });
      }
    }
    if (feedStartIso && feedEndIso && feedStartIso > feedEndIso) {
      collector.add({
        severity: 'blocking',
        category: 'date_range',
        file: 'feed_info.txt',
        row: feedRow.rowNumber,
        field: 'feed_end_date',
        code: 'INVERTED_FEED_DATE_RANGE',
        message: 'feed_start_date no puede ser posterior a feed_end_date.',
      });
    }
  }

  const tripsById = new Map<
    string,
    {
      tripId: string;
      routeId: string;
      serviceId: string;
      directionId: string;
      headsign: string;
      shapeId: string;
    }
  >();
  for (const row of parsedTrips.rows) {
    const tripId = row.values.trip_id ?? '';
    const routeId = row.values.route_id ?? '';
    const serviceId = row.values.service_id ?? '';

    if (!tripId) {
      collector.add({
        severity: 'blocking',
        category: 'schema',
        file: 'trips.txt',
        row: row.rowNumber,
        field: 'trip_id',
        code: 'MISSING_TRIP_ID',
        message: `Falta trip_id en la fila ${row.rowNumber} de trips.txt.`,
      });
      continue;
    }
    if (tripsById.has(tripId)) {
      collector.add({
        severity: 'blocking',
        category: 'duplicate_id',
        file: 'trips.txt',
        row: row.rowNumber,
        field: 'trip_id',
        code: 'DUPLICATE_TRIP_ID',
        message: `trip_id duplicado («${tripId}») en la fila ${row.rowNumber} de trips.txt.`,
      });
      continue;
    }
    if (!routesById.has(routeId)) {
      collector.add({
        severity: 'blocking',
        category: 'relation',
        file: 'trips.txt',
        row: row.rowNumber,
        field: 'route_id',
        code: 'UNKNOWN_ROUTE_REF',
        message: `El viaje «${tripId}» referencia una línea inexistente («${routeId}»).`,
      });
      continue;
    }
    if (!declaredServiceIds.has(serviceId)) {
      collector.add({
        severity: 'blocking',
        category: 'relation',
        file: 'trips.txt',
        row: row.rowNumber,
        field: 'service_id',
        code: 'UNKNOWN_SERVICE_REF',
        message: `El viaje «${tripId}» referencia un servicio inexistente («${serviceId}»).`,
      });
      continue;
    }

    tripsById.set(tripId, {
      tripId,
      routeId,
      serviceId,
      directionId: row.values.direction_id ?? '',
      headsign: row.values.trip_headsign ?? '',
      shapeId: row.values.shape_id ?? '',
    });
  }

  const visitsByTrip = new Map<
    string,
    Array<{
      stopId: string;
      sequence: number;
      arrivalSec: number;
      departureSec: number;
      shapeDistance: number | null;
      rowNumber: number;
    }>
  >();

  for (const row of parsedStopTimes.rows) {
    const tripId = row.values.trip_id ?? '';
    const stopId = row.values.stop_id ?? '';
    const seq = Number(row.values.stop_sequence);
    const arrivalSec = parseGtfsTimeSeconds(row.values.arrival_time ?? '');
    const departureSec = parseGtfsTimeSeconds(row.values.departure_time ?? '');

    if (!tripsById.has(tripId)) {
      collector.add({
        severity: 'blocking',
        category: 'relation',
        file: 'stop_times.txt',
        row: row.rowNumber,
        field: 'trip_id',
        code: 'UNKNOWN_TRIP_REF',
        message: `stop_times.txt fila ${row.rowNumber} referencia un viaje inexistente («${tripId}»).`,
      });
      continue;
    }
    if (!stopsById.has(stopId)) {
      collector.add({
        severity: 'blocking',
        category: 'relation',
        file: 'stop_times.txt',
        row: row.rowNumber,
        field: 'stop_id',
        code: 'UNKNOWN_STOP_REF',
        message: `stop_times.txt fila ${row.rowNumber} referencia una parada inexistente («${stopId}»).`,
      });
      continue;
    }
    if (!Number.isInteger(seq) || seq < 0) {
      collector.add({
        severity: 'blocking',
        category: 'format',
        file: 'stop_times.txt',
        row: row.rowNumber,
        field: 'stop_sequence',
        code: 'INVALID_STOP_SEQUENCE',
        message: `stop_sequence inválido en stop_times.txt fila ${row.rowNumber}.`,
      });
      continue;
    }
    if (arrivalSec === null || departureSec === null || departureSec < arrivalSec) {
      collector.add({
        severity: 'blocking',
        category: 'format',
        file: 'stop_times.txt',
        row: row.rowNumber,
        field: 'arrival_time',
        code: 'INVALID_STOP_TIME',
        message: `Horario inválido (esperado HH:MM:SS con salida >= llegada) en stop_times.txt fila ${row.rowNumber}.`,
      });
      continue;
    }

    const shapeDistRaw = row.values.shape_dist_traveled ?? '';
    const shapeDistance =
      shapeDistRaw.length > 0 && Number.isFinite(Number(shapeDistRaw))
        ? Number(shapeDistRaw)
        : null;

    const list = visitsByTrip.get(tripId) ?? [];
    list.push({
      stopId,
      sequence: seq,
      arrivalSec,
      departureSec,
      shapeDistance,
      rowNumber: row.rowNumber,
    });
    visitsByTrip.set(tripId, list);
  }

  for (const [tripId, visits] of visitsByTrip.entries()) {
    visits.sort((a, b) => a.sequence - b.sequence);
    for (let index = 1; index < visits.length; index += 1) {
      if (visits[index]!.sequence === visits[index - 1]!.sequence) {
        collector.add({
          severity: 'blocking',
          category: 'duplicate_id',
          file: 'stop_times.txt',
          row: visits[index]!.rowNumber,
          field: 'stop_sequence',
          code: 'DUPLICATE_STOP_SEQUENCE',
          message: `stop_sequence repetido (${visits[index]!.sequence}) en el viaje «${tripId}».`,
        });
      }
    }
  }

  const campusStops = [...stopsById.values()].filter((stop) => stop.withinCampus);
  const campusStopIds = new Set(campusStops.map((stop) => stop.externalStopId));
  if (campusStops.length === 0) {
    collector.add({
      severity: 'blocking',
      category: 'empty_campus_scope',
      file: 'stops.txt',
      code: 'NO_STOPS_IN_CAMPUS_COVERAGE',
      message:
        'El snapshot no contiene ninguna parada dentro de la cobertura aproximada del Campus de Moncloa.',
    });
  }

  const declaredServiceStart =
    feedStartIso ??
    (serviceStartDates.length > 0 ? serviceStartDates.sort()[0]! : null);
  const declaredServiceEnd =
    feedEndIso ??
    (serviceEndDates.length > 0
      ? serviceEndDates.sort()[serviceEndDates.length - 1]!
      : null);
  const validityState = evaluateGtfsServiceValidity(
    declaredServiceStart,
    declaredServiceEnd,
    now,
  );

  // Explicit non-blocking policy (HU-075 & HU-080): missing service period or expired service
  // period generates actionable warnings without blocking explicit review or overwriting prior snapshot on error.
  if (validityState === 'unknown') {
    collector.add({
      severity: 'warning',
      category: 'date_range',
      file: hasCalendar ? 'calendar.txt' : 'calendar_dates.txt',
      code: 'UNDECLARED_SERVICE_PERIOD',
      message:
        'El feed no declara un intervalo de servicio evaluable; quedará etiquetado como vigencia no declarada/desconocida.',
    });
  } else if (validityState === 'outdated') {
    collector.add({
      severity: 'warning',
      category: 'date_range',
      file: feedEndIso ? 'feed_info.txt' : 'calendar.txt',
      code: 'EXPIRED_SERVICE_PERIOD',
      message: `El intervalo de servicio declarado finalizó el ${declaredServiceEnd}; se marcará como desactualizado al publicarse.`,
    });
  }

  if (!parsedShapes) {
    collector.add({
      severity: 'warning',
      category: 'schema',
      file: 'shapes.txt',
      code: 'SHAPES_NOT_INCLUDED',
      message:
        'No se incluyó shapes.txt; se conservará la secuencia de paradas sin trazado geométrico de línea.',
    });
  }

  const neededShapeIds = new Set<string>();
  const campusTrips: Array<{
    trip: {
      tripId: string;
      routeId: string;
      serviceId: string;
      directionId: string;
      headsign: string;
      shapeId: string;
    };
    campusVisits: Array<{
      stopId: string;
      sequence: number;
      arrivalSec: number;
      departureSec: number;
      shapeDistance: number | null;
    }>;
  }> = [];

  for (const trip of tripsById.values()) {
    const visits = visitsByTrip.get(trip.tripId) ?? [];
    const campusVisits = visits.filter((visit) => campusStopIds.has(visit.stopId));
    if (campusVisits.length === 0) continue;
    if (trip.shapeId) neededShapeIds.add(trip.shapeId);
    campusTrips.push({ trip, campusVisits });
  }

  const shapesById = clipShapesToCampus(parsedShapes, neededShapeIds, collector);

  if (collector.blockingCount > 0) {
    return {
      blockingCount: collector.blockingCount,
      warningCount: collector.warningCount,
      issues: collector.issues,
      declaredServiceStart,
      declaredServiceEnd,
      validityState,
      staged: null,
    };
  }

  const patternsByRoute = new Map<string, Map<string, StagedTransitPattern>>();
  for (const { trip, campusVisits } of campusTrips) {
    const stopIds = campusVisits.map((visit) => visit.stopId);
    const key = `${trip.directionId}|${trip.headsign}|${trip.shapeId}|${stopIds.join(',')}`;
    const routePatterns = patternsByRoute.get(trip.routeId) ?? new Map();
    let pattern = routePatterns.get(key);
    if (!pattern) {
      pattern = {
        id: `${trip.routeId}-${routePatterns.size + 1}`,
        directionId: trip.directionId,
        headsign: trip.headsign,
        stopIds,
        shapeDistances: campusVisits.map((visit) => visit.shapeDistance),
        shapes: trip.shapeId ? (shapesById.get(trip.shapeId) ?? []) : [],
        trips: [],
      };
      routePatterns.set(key, pattern);
      patternsByRoute.set(trip.routeId, routePatterns);
    }
    pattern.trips.push({
      serviceId: trip.serviceId,
      arrivals: campusVisits.map((visit) => visit.arrivalSec),
      departures: campusVisits.map((visit) => visit.departureSec),
    });
  }

  let patternsCount = 0;
  let tripsCount = 0;
  const stagedLines: StagedTransitLine[] = [];
  for (const [routeId, routePatterns] of patternsByRoute.entries()) {
    const route = routesById.get(routeId);
    if (!route) continue;
    const patterns = [...routePatterns.values()];
    const lineStopIds = new Set<string>();
    for (const pattern of patterns) {
      patternsCount += 1;
      tripsCount += pattern.trips.length;
      for (const stopId of pattern.stopIds) {
        lineStopIds.add(stopId);
      }
      pattern.trips.sort((a, b) => (a.departures[0] ?? 0) - (b.departures[0] ?? 0));
    }
    stagedLines.push({
      externalLineId: route.externalLineId,
      reference: route.reference,
      name: route.name,
      color: route.color,
      textColor: route.textColor,
      sourceUrl: route.sourceUrl,
      stopIds: [...lineStopIds].sort(),
      patterns,
    });
  }

  stagedLines.sort((a, b) => a.reference.localeCompare(b.reference, 'es'));
  const cleanStops: StagedTransitStop[] = campusStops
    .map((stop) => ({
      externalStopId: stop.externalStopId,
      name: stop.name,
      reference: stop.reference,
      coordinates: stop.coordinates,
      sourceUrl: stop.sourceUrl,
    }))
    .sort((a, b) => a.externalStopId.localeCompare(b.externalStopId, 'es'));

  return {
    blockingCount: collector.blockingCount,
    warningCount: collector.warningCount,
    issues: collector.issues,
    declaredServiceStart,
    declaredServiceEnd,
    validityState,
    staged: {
      declaredServiceStart,
      declaredServiceEnd,
      validityState,
      services,
      serviceExceptions,
      stops: cleanStops,
      lines: stagedLines,
      patternsCount,
      tripsCount,
    },
  };
}
