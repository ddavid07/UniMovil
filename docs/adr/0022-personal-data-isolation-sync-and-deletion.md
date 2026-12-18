# ADR-0022: aislamiento, sincronización y borrado de preferencias, rutas e historial personal

- **Estado:** Aceptada
- **Fecha:** 2026-12-04
- **Decisores:** Equipo UniMovil
- **Sustituye parcialmente:** ADR-0009 (para cuentas autenticadas que persisten rutas/historial o comparten enlaces `v=1` con origen `currentLocation` dentro del campus)
- **Relacionado con:** ADR-0001, ADR-0002, ADR-0003, ADR-0005, ADR-0009, ADR-0010, ADR-0012, ADR-0014, ADR-0015 y ADR-0017

## Contexto

El Sprint 12 introduce persistencia personal privada más allá del perfil y los favoritos (`Sprint 6`): preferencias de movilidad (`HU-062`), preferencias de notificaciones y horario de silencio (`HU-063`), preferencias de presentación e idioma (`HU-065`), rutas habituales guardadas (`HU-029`), historial reciente con control de consentimiento (`HU-061`, `HU-092`), acceso comprensible a los datos propios (`HU-093`) y enlaces públicos compartibles sin datos personales (`HU-017`, `HU-066`).

Para evitar filtraciones entre cuentas, conflictos silenciosos entre sesiones o conservación indebida de ubicaciones y trazas personales, es necesario fijar el modelo de aislamiento, retención, sincronización y borrado antes de conectar clientes móvil/web o un proveedor push (`T4`).

## Decisión

- **Aislamiento estricto por propietario con RLS y mínimo privilegio (`HU-090`, `HU-091`):** las tablas `unimovil.user_preferences`, `unimovil.saved_routes` y `unimovil.recent_history` (migración `0008_personal_preferences_routes_and_history.sql`) habilitan `ROW LEVEL SECURITY` con políticas únicas de propietario (`user_id = auth.uid()`) para el rol `authenticated` y sin permisos para `anon`. Todos los endpoints `/api/me/*` usan `@UseGuards(AuthGuard)` y ejecutan sus consultas mediante `DatabaseService.withRole('authenticated', user.id, ...)` sin confiar en identificadores enviados por el cliente.
- **Separación entre preferencias generales persistentes (`HU-062`) y accesibilidad de sesión (`HU-040`):** `unimovil.user_preferences` almacena medios preferidos (`preferred_modes`: `walking` | `transit`), prioridad (`fastest` | `accessible` | `fewest_transfers`), categorías de avisos (`notify_favorites`, `notify_own_incidents`, `notify_general_alerts`), franja de silencio validada (`quiet_hours_enabled`, `quiet_hours_start` <> `quiet_hours_end` en formato `HH:MM`), presentación (`language`: `es` | `en`, `distance_unit`: `metric` | `imperial`, `time_format`: `24h` | `12h`) y consentimiento de historial (`save_recent_history`). Estas preferencias no sustituyen el control de sesión `avoidStairs` ni ocultan alternativas válidas en rutas (`HU-062.4`), y el restablecimiento por sección (`POST /api/me/preferences/reset`) preserva las demás categorías (`HU-063.5`).
- **Sincronización optimista por revisión (`expectedRevision`):** tanto `user_preferences` como `saved_routes` mantienen una columna `revision` incremental. Si una actualización envía `expectedRevision` obsoleta frente al estado persistido en PostgreSQL (`SELECT ... FOR UPDATE`), la API responde `409 Conflict` para evitar sobrescrituras silenciosas entre sesiones.
- **Minimización y retención acotada sin ubicación continua (`HU-029.5`, `HU-061`, `HU-092`):** las rutas guardadas (`máximo 50 por cuenta`) y entradas de ruta del historial solo almacenan identificadores públicos (`place` / `stop`) o puntos de campus validados explícitamente dentro del polígono de cobertura del Campus de Moncloa (`@unimovil/contracts`). `POST /api/me/history` comprueba `save_recent_history` dentro de la misma transacción: si es `false`, no persiste datos (`{ persisted: false, entry: null }`). El historial conserva un máximo de `30` entradas recientes por cuenta mediante poda transaccional y admite borrado individual (`DELETE /api/me/history/:id`) o completo (`DELETE /api/me/history`).
- **Borrado en cascada completo e inspección transparente (`HU-006`, `HU-093`):** las tres tablas referencian `auth.users(id) ON DELETE CASCADE`, por lo que `DELETE /api/me` elimina atómicamente identidad, perfil, favoritos, sesiones web, incidencias, preferencias, rutas guardadas e historial reciente. `GET /api/me/personal-data` expone un resumen comprensible de los datos propios y su finalidad/retención.
- **Contrato versionado con lista blanca para enlaces públicos (`HU-017`, `HU-066`):** `packages/contracts/src/personalization.ts` define la versión `v=1` y los parámetros permitidos (`placeId`, `mode`, `ok/or/ol/olat/olon`, `dk/dr/dl/dlat/dlon`) validando coordenadas dentro del campus y excluyendo identificadores de usuario, tokens o historial.
- **Notificaciones del Sprint 12:** el evento, buzón privado y presentación local/foreground se deciden en [ADR-0023](0023-in-app-notifications-and-local-presentation.md); no se guardan tokens ni se configura envío remoto en segundo plano.

## Alternativas consideradas

- **Guardar preferencias e historial exclusivamente en almacenamiento local del dispositivo:** descartada porque impediría sincronizar rutas guardadas, preferencias y consentimientos entre móvil y web autenticados (`HU-029`, `HU-062`, `HU-063`) y rompería la transparencia y borrado centralizado (`HU-006`, `HU-093`). Para usuarios sin sesión (`HU-001`, `HU-065`), la presentación y permisos se gestionan localmente sin crear cuenta.
- **Combinar historial reciente y rutas guardadas en una sola tabla genérica sin restricciones `CHECK`:** descartada porque mezcla ciclo de vida (poda de 30 entradas con opt-out frente a edición/renombrado explícito hasta 50 rutas) y debilita las invariantes de esquema en PostgreSQL.

## Consecuencias

- Se añade la migración `apps/api/drizzle/0008_personal_preferences_routes_and_history.sql`, los módulos `PersonalizationService` y `PersonalizationController` en `apps/api/src/account/`, los contratos y utilidades de enlaces en `packages/contracts/src/personalization.ts`, las pruebas unitarias/servicio en `apps/api/test/personalization.spec.ts` y la verificación integral en `scripts/test-local-supabase.mjs`.
- Las preferencias, rutas, enlaces públicos compartidos, traducciones (`es`/`en`) y gestión de permisos en clientes móvil y web (`apps/mobile`) consumen este contrato en el corte de interfaz correspondiente.

## Referencias

- [Plan del Sprint 12](../iterations/sprint-12/README.md)
- [HU-006, HU-007](../requirements/user-stories/01-account-access.md) · [HU-017](../requirements/user-stories/02-campus-map-search-and-places.md) · [HU-029](../requirements/user-stories/03-routes-and-transit.md) · [HU-061–HU-066](../requirements/user-stories/06-personalization-and-notifications.md) · [HU-090–HU-093](../requirements/user-stories/08-security-privacy-and-quality.md)
- [ADR-0015 — Identidad Supabase y sesiones](0015-supabase-auth-and-sessions.md)
