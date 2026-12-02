import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { readFile } from 'node:fs/promises';

const envText = await readFile('.env.local', 'utf8');
for (const line of envText.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const separator = line.indexOf('=');
  process.env[line.slice(0, separator)] = line.slice(separator + 1);
}

if (!process.env.MIGRATION_DATABASE_URL) {
  throw new Error('Run npm run local:env before seeding local data.');
}

const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
await client.connect();
try {
  await client.query(
    `INSERT INTO unimovil.incidents
       (public_id, category, description, public_summary, approximate_zone,
        operational_status, visibility, revision, published_revision, location)
     VALUES (
       'local-demo-access-obstruction',
       'access_obstruction',
       'Ejemplo local sintético para probar el mapa. No describe una incidencia real.',
       'Ejemplo local sintético para probar el mapa. No describe una incidencia real.',
       'Entorno de Ciudad Universitaria (ejemplo sintético)',
       'under_review',
       'published',
       1,
       1,
       extensions.ST_SetSRID(
         extensions.ST_MakePoint(-3.7262::double precision, 40.4486::double precision),
         4326
       )::extensions.geography
     )
     ON CONFLICT (public_id) DO NOTHING`,
  );
  await client.query(
    `INSERT INTO unimovil.notices
       (public_id, title, summary, body, category, priority, status,
        affected_zone, place_id, location, source_name, source_reference,
        is_restriction, affects_routing, route_impact_note, starts_at, expires_at)
     VALUES (
       'local-demo-campus-notice',
       'Aviso sintético de ejemplo: paso peatonal en revisión',
       'Dato de demostración local. No representa un corte oficial de la UCM.',
       'Este aviso sintético permite comprobar el flujo local de consulta y administración de avisos sin datos reales.',
       'maintenance',
       'medium',
       'published',
       'Entorno de Ciudad Universitaria (ejemplo sintético)',
       NULL,
       extensions.ST_SetSRID(
         extensions.ST_MakePoint(-3.7262::double precision, 40.4486::double precision),
         4326
       )::extensions.geography,
       'Seed sintético local de UniMovil',
       'local-seed-sprint-9',
       true,
       false,
       NULL,
       now() - interval '1 hour',
       now() + interval '14 days'
     )
     ON CONFLICT (public_id) DO NOTHING`,
  );
  await client.query(
    `INSERT INTO unimovil.catalog_data_sources
       (dataset_key, display_name, domain, source_name, acquisition_method, license, validity_days, last_checked_at, sync_status)
     VALUES
       ('catalog_categories', 'Categorías del catálogo', 'categories', 'Revisión editorial UniMovil', 'manual_editorial', 'Uso interno / publicación UniMovil', NULL, now(), 'ok'),
       ('catalog_places', 'Lugares y edificios del campus', 'places', 'OpenStreetMap y revisión UniMovil', 'openstreetmap_odbl', 'ODbL-1.0', 365, '2026-11-23T12:00:00Z'::timestamptz, 'ok'),
       ('catalog_accessibility', 'Recursos y accesos de movilidad', 'accessibility', 'Revisión editorial UniMovil', 'manual_editorial', 'Revisión interna UniMovil', 90, now(), 'ok')
     ON CONFLICT (dataset_key) DO NOTHING`,
  );

  const defaultCategories = [
    [
      'building',
      'Edificios',
      'Facultades, centros y edificios del campus.',
      'building',
      'E',
      10,
    ],
    [
      'transport',
      'Transporte',
      'Paradas de autobús y metro próximas al campus.',
      'transport',
      'T',
      20,
    ],
    [
      'parking',
      'Aparcamientos',
      'Zonas de estacionamiento en el campus.',
      'parking',
      'P',
      30,
    ],
    [
      'bicycle',
      'Bicicletas',
      'Puntos de préstamo o estacionamiento ciclista.',
      'bicycle',
      'B',
      40,
    ],
    [
      'service',
      'Servicios',
      'Bibliotecas y servicios universitarios.',
      'service',
      'S',
      50,
    ],
    [
      'entrance',
      'Accesos',
      'Puertas y accesos peatonales o rodados.',
      'entrance',
      'A',
      60,
    ],
  ];

  const categoryIds = new Map();
  for (const [
    code,
    name,
    description,
    iconKey,
    iconText,
    displayOrder,
  ] of defaultCategories) {
    const newId = randomUUID();
    const inserted = await client.query(
      `INSERT INTO unimovil.catalog_categories
         (id, code, name, description, icon_key, icon_text, display_order, status, has_pending_changes, published_snapshot, published_revision, published_at, reviewed_at)
       VALUES (
         $7::uuid, $1, $2, $3, $4, $5, $6, 'published', false,
         jsonb_build_object('id', $7::text, 'code', $1::text, 'name', $2::text, 'description', $3::text, 'iconKey', $4::text, 'iconText', $5::text, 'displayOrder', $6::integer),
         1, now(), now()
       )
       ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
       RETURNING id`,
      [code, name, description, iconKey, iconText, displayOrder, newId],
    );
    categoryIds.set(code, inserted.rows[0].id);
  }

  const rawPlaces = await readFile(
    'apps/mobile/src/features/campus/data/campus-places.json',
    'utf8',
  );
  const places = JSON.parse(rawPlaces);
  for (const place of places) {
    const categoryId = categoryIds.get(place.category);
    if (!categoryId) continue;
    const categoryName =
      defaultCategories.find((item) => item[0] === place.category)?.[1] ??
      place.category;
    const checkedIso = `${place.source.checkedAt}T12:00:00.000Z`;
    const snapshot = {
      publicId: place.id,
      categoryId,
      categoryCode: place.category,
      categoryName,
      name: place.name,
      description: null,
      aliases: place.aliases ?? [],
      accessNotes: null,
      coordinates: place.coordinates,
      sourceName: 'OpenStreetMap',
      sourceReference: place.source.url,
      sourceLicense: place.source.license,
      checkedAt: checkedIso,
      sourceExpiresAt: null,
    };
    await client.query(
      `INSERT INTO unimovil.catalog_places
         (public_id, category_id, name, aliases, location, source_name, source_reference, source_license, checked_at, status, has_pending_changes, published_snapshot, published_revision, published_at)
       VALUES (
         $1, $2, $3, $4::jsonb,
         extensions.ST_SetSRID(extensions.ST_MakePoint($5::double precision, $6::double precision), 4326)::extensions.geography,
         'OpenStreetMap', $7, $8, $9::timestamptz, 'published', false, $10::jsonb, 1, now()
       )
       ON CONFLICT (public_id) DO NOTHING`,
      [
        place.id,
        categoryId,
        place.name,
        JSON.stringify(place.aliases ?? []),
        place.coordinates.longitude,
        place.coordinates.latitude,
        place.source.url,
        place.source.license,
        checkedIso,
        JSON.stringify(snapshot),
      ],
    );
  }

  const rawTransit = await readFile(
    'apps/mobile/src/features/campus/data/campus-transit.json',
    'utf8',
  );
  const transit = JSON.parse(rawTransit);
  const toIsoDate = (compact) =>
    typeof compact === 'string' && /^\d{8}$/.test(compact)
      ? `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`
      : null;
  const serviceStarts = (transit.services ?? [])
    .map((service) => toIsoDate(service.startDate))
    .filter(Boolean)
    .sort();
  const serviceEnds = (transit.services ?? [])
    .map((service) => toIsoDate(service.endDate))
    .filter(Boolean)
    .sort();
  const declaredStart = serviceStarts[0] ?? null;
  const declaredEnd = serviceEnds[serviceEnds.length - 1] ?? null;
  const baselineSha = transit.source.archiveSha256;
  const checkedAtIso = `${transit.source.checkedAt}T12:00:00.000Z`;
  const existingSnapshot = await client.query(
    `SELECT singleton_key FROM unimovil.transit_active_snapshot WHERE singleton_key = 'emt_gtfs'`,
  );
  if (existingSnapshot.rowCount === 0) {
    const baselineRunId = randomUUID();
    await client.query(
      `INSERT INTO unimovil.transit_import_runs
         (id, source_name, source_url, license, file_name, archive_sha256, status,
          provider_updated_at, declared_service_start, declared_service_end, validity_state,
          blocking_count, warning_count, issues, diff_summary, applied_at)
       VALUES (
         $1::uuid, $2, $3, $4, 'campus-transit.json', $5, 'applied',
         $6::timestamptz, $7::date, $8::date, 'valid', 0, 0, '[]'::jsonb,
         $9::jsonb, $10::timestamptz
       )`,
      [
        baselineRunId,
        transit.source.name,
        transit.source.datasetUrl,
        transit.source.license,
        baselineSha,
        transit.source.updatedAt,
        declaredStart,
        declaredEnd,
        JSON.stringify({
          stopsCreated: (transit.stops ?? []).length,
          stopsUpdated: 0,
          stopsDeactivated: 0,
          linesCreated: (transit.lines ?? []).length,
          linesUpdated: 0,
          linesDeactivated: 0,
          servicesCount: (transit.services ?? []).length,
          exceptionsCount: (transit.serviceExceptions ?? []).length,
          patternsCount: (transit.lines ?? []).reduce(
            (sum, line) => sum + (line.patterns?.length ?? 0),
            0,
          ),
          tripsCount: (transit.lines ?? []).reduce(
            (sum, line) =>
              sum +
              (line.patterns ?? []).reduce(
                (pSum, pattern) => pSum + (pattern.trips?.length ?? 0),
                0,
              ),
            0,
          ),
          unchangedSkipped: 0,
        }),
        checkedAtIso,
      ],
    );
    await client.query(
      `INSERT INTO unimovil.transit_active_snapshot
         (singleton_key, active_import_run_id, archive_sha256, source_name, source_url,
          license, license_url, provider_updated_at, last_imported_at, last_checked_at,
          declared_service_start, declared_service_end)
       VALUES (
         'emt_gtfs', $1::uuid, $2, $3, $4, $5, $6,
         $7::timestamptz, $8::timestamptz, $8::timestamptz, $9::date, $10::date
       )
       ON CONFLICT (singleton_key) DO NOTHING`,
      [
        baselineRunId,
        baselineSha,
        transit.source.name,
        transit.source.datasetUrl,
        transit.source.license,
        transit.source.licenseUrl,
        transit.source.updatedAt,
        checkedAtIso,
        declaredStart,
        declaredEnd,
      ],
    );
    for (const stop of transit.stops ?? []) {
      await client.query(
        `INSERT INTO unimovil.transit_stops
           (source_kind, external_stop_id, name, reference, location, source_url, last_snapshot_run_id)
         VALUES (
           'gtfs_emt', $1, $2, $3,
           extensions.ST_SetSRID(extensions.ST_MakePoint($4::double precision, $5::double precision), 4326)::extensions.geography,
           $6, $7::uuid
         )
         ON CONFLICT (source_kind, external_stop_id) DO NOTHING`,
        [
          stop.id,
          stop.name,
          stop.reference,
          stop.coordinates.longitude,
          stop.coordinates.latitude,
          stop.url ?? null,
          baselineRunId,
        ],
      );
    }
    for (const line of transit.lines ?? []) {
      await client.query(
        `INSERT INTO unimovil.transit_lines
           (source_kind, external_line_id, reference, name, color, text_color, source_url,
            patterns, services, service_exceptions, last_snapshot_run_id)
         VALUES (
           'gtfs_emt', $1, $2, $3, $4, $5, $6,
           $7::jsonb, $8::jsonb, $9::jsonb, $10::uuid
         )
         ON CONFLICT (source_kind, external_line_id) DO NOTHING`,
        [
          line.id,
          line.reference,
          line.name,
          line.color ?? '#163C6B',
          line.textColor ?? '#FFFFFF',
          line.url ?? null,
          JSON.stringify(line.patterns ?? []),
          JSON.stringify(transit.services ?? []),
          JSON.stringify(transit.serviceExceptions ?? []),
          baselineRunId,
        ],
      );
    }
  }
} finally {
  await client.end();
}

console.log(
  'Inserted synthetic local public incident, notice, and baseline catalog fixtures if absent.',
);
