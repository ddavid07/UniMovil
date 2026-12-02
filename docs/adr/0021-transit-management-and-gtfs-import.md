# ADR-0021: gestión manual de transporte e importación atómica GTFS EMT

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Decisores:** Equipo UniMovil
- **Relacionado con:** ADR-0002, ADR-0003, ADR-0008, ADR-0013, ADR-0015 y ADR-0020

## Contexto

Las historias `HU-072`, `HU-074`, `HU-075` y `HU-080` (Sprint 11) sustituyen el flujo exclusivamente estático de `campus-transit.json` por un modelo persistido en PostgreSQL/PostGIS que combina líneas y paradas manuales con snapshots oficiales estáticos GTFS de EMT Madrid cargados manualmente por un administrador, manteniendo trazabilidad de errores, vigencia diferenciada por fechas, atomicidad ante fallos e inmutabilidad de los campos fuente de EMT.

## Decisión

- **Separación de origen (`manual` frente a `gtfs_emt`) y bloqueo de edición manual sobre datos EMT (`HU-072`):** las tablas `unimovil.transit_stops` y `unimovil.transit_lines` distinguen el origen en la clave única `(source_kind, external_*_id)` y mediante restricciones `CHECK`: solo los registros `manual` admiten `manual_quality_status` (`provisional` | `confirmed`) y edición de atributos, recorridos o salidas (`PATCH /api/admin/transit/...`). Cualquier intento de editar campos de un registro `gtfs_emt` responde `409 Conflict` (`GTFS_IMMUTABLE_SOURCE`) y queda auditado.
- **Desactivación administrativa local persistente e independiente de la omisión en snapshot (`HU-072.5`, `HU-074.4`):** las columnas `local_deactivated`, `local_deactivation_reason`, `local_deactivated_by` y `local_deactivated_at` permanecen ortogonales a las columnas de origen y no se sobrescriben durante un `UPSERT` de importación GTFS. Si un nuevo snapshot válido omite una entidad previamente importada, esta conserva su fila histórica (`DELETE` revocado a `unimovil_runtime`) y pasa a `source_missing_in_latest_snapshot = true`. Las vistas públicas `unimovil.public_transit_stops` y `unimovil.public_transit_lines` (`security_barrier = true`, `security_invoker = true`) exponen únicamente filas con `local_deactivated = false AND source_missing_in_latest_snapshot = false`.
- **Parser ZIP/CSV defensivo en servidor sin dependencias nuevas ni descargas automáticas:** la validación de archivos `.zip` cargados manualmente en `POST /api/admin/transit/imports/preview` utiliza `node:zlib` (`inflateRawSync`), lectura estricta del directorio central y parser CSV RFC-4180 en `apps/api/src/transit/`, rechazando archivos truncados, rutas transversales (`..` / absolutas), cifrado, entradas excesivas (`> 64`), descompresión mayor de `32 MiB` por archivo o `64 MiB` totales, relaciones de compresión anómalas y archivos ZIP mayores de `20 MiB`.
- **Política explícita de errores bloqueantes frente a advertencias no bloqueantes (`HU-074`, `HU-080`):**
  - **Bloqueantes (`status = 'preview_blocked'`, impiden `apply` y dejan intacto el snapshot activo):** ZIP inválido o inseguro; ausencia de `stops.txt`, `routes.txt`, `trips.txt`, `stop_times.txt` o de ambos (`calendar.txt` y `calendar_dates.txt`); cabeceras obligatorias ausentes o filas con distinto número de columnas; claves primarias o `(trip_id, stop_sequence)` duplicadas; coordenadas o tiempos `HH:MM:SS` inválidos (`salida < llegada`); rangos `start_date > end_date`; integridad referencial rota en `trips`/`stop_times`; o ninguna parada dentro del polígono de cobertura del Campus de Moncloa (`@unimovil/contracts`).
  - **Advertencias no bloqueantes (`severity = 'warning'`, visibles en la vista previa antes de confirmar):** ausencia de `shapes.txt` (mantiene orden de paradas sin polilínea); intervalo de servicio no evaluable (`validityState = 'unknown'`, `UNDECLARED_SERVICE_PERIOD`); e intervalo de servicio con `end_date` anterior a la fecha actual en `Europe/Madrid` (`validityState = 'outdated'`, `EXPIRED_SERVICE_PERIOD`).
- **Staging, transacción única, idempotencia por SHA-256 y protección ante fallos (`HU-074`, `HU-080`):** `unimovil.transit_import_runs` almacena el resumen saneado (máximo `50` incidencias accionables con archivo, fila, campo y causa, sin trazas internas), el conteo previsto de altas/actualizaciones/bajas y, solo cuando `blocking_count = 0` y no coincide con el `archive_sha256` activo, el `staged_payload`. La aplicación (`POST /api/admin/transit/imports/:id/apply`) adquiere `pg_advisory_xact_lock`, comprueba opcionalmente `expectedActiveSnapshotRevision`, retorna `noop_idempotent` si el hash ya es el activo y ejecuta todo el `UPSERT`, marcado lógico de ausencias, promoción de snapshot en `unimovil.transit_active_snapshot` y auditoría dentro de una única transacción PostgreSQL. Cualquier fallo inesperado aborta la transacción manteniendo intacto el snapshot previo y registra un estado `failed` saneado fuera de la transacción revertida.
- **Separación de fechas GTFS (`HU-075`) y matriz de permisos (`HU-072`/`HU-074`/`HU-075`/`HU-080`):** `transit_active_snapshot` conserva por separado `provider_updated_at`, `last_imported_at`, `last_checked_at` y `declared_service_start..declared_service_end`; consultar o marcar comprobación manual (`POST /api/admin/transit/health/check`) no altera las fechas de importación ni de proveedor. `manager` y `admin` gestionan transporte manual, desactivaciones locales y consulta de salud; `admin` concentra en exclusiva previsualización, aplicación e historial de errores de importaciones GTFS.

## Alternativas consideradas

- **Reutilizar el script Python `scripts/import-transit-gtfs.py` invocando subprocesos desde NestJS:** descartada para evitar dependencia de runtime Python en producción y facilitar tipado estricto, validación por fila/campo, límites de zip-bomb y staging transaccional en Node/TypeScript. El script sigue disponible como utilidad CLI offline sobre `campus-transit.json`.
- **Añadir librerías externas de descompresión ZIP (`adm-zip` / `jszip`):** descartada para mantener el grafo de dependencias mínimo siguiendo la política del repositorio (`node:zlib` cubre archivos GTFS estándar sin dependencias adicionales).
- **Aplicar filas parcialmente si falla una entidad durante la importación:** descartada porque rompería `HU-074.4` y `HU-080.4` dejando datos inconsistentes entre paradas, líneas y horarios.

## Consecuencias

- **Esquema y API:** la migración Drizzle `0007_transit_management_and_gtfs_imports.sql` crea `transit_import_runs`, `transit_active_snapshot`, `transit_stops`, `transit_lines`, las vistas públicas `public_transit_stops` y `public_transit_lines`, amplía los `CHECK` de `incident_audit_events`, actualiza `scripts/setup-local-db-role.mjs` y siembra el snapshot base desde `campus-transit.json` en `scripts/seed-local-incidents.mjs`. Los módulos NestJS viven en `apps/api/src/transit/` con contratos en `packages/contracts/src/transit-admin.ts`.
- **Trabajo posterior del Sprint 11:** la interfaz administrativa explicable en `apps/admin` (`T6`), la adaptación del cliente público móvil/web (`T7`), las pruebas integradas en Supabase local (`test:local-supabase`), las exportaciones/validaciones móviles y la aceptación formal del Product Owner se completan en sus cortes correspondientes.

## Referencias

- [HU-072, HU-074, HU-075 y HU-080](../requirements/user-stories/07-administration-and-data.md)
- [Plan del Sprint 11](../iterations/sprint-11/README.md)
- [ADR-0013 — Horarios GTFS EMT y rutas de autobús](0013-emt-gtfs-and-transit-routing.md)
- [ADR-0020 — Gobierno editorial del catálogo y roles](0020-catalog-accessibility-health-and-account-governance.md)
