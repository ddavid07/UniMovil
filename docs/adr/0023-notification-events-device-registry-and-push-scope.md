# ADR-0023: evaluación de proveedores push, registro seguro de dispositivos y bandeja de eventos idempotentes

- **Estado:** Aceptada
- **Fecha:** 2026-12-05
- **Decisores:** Equipo UniMovil
- **Relacionado con:** ADR-0002, ADR-0003, ADR-0009, ADR-0010, ADR-0014, ADR-0015, ADR-0018, ADR-0019 y ADR-0022

## Contexto

Las historias `HU-063` y `HU-064` (junto con `HU-007` y `HU-090`–`HU-093`) plantean permitir que una persona autenticada reciba avisos relevantes sobre sus favoritos, sus propias incidencias y alertas generales del campus, respetando las categorías habilitadas, el horario de silencio, los permisos del sistema operativo/navegador, la ausencia de duplicados y el acceso directo al elemento afectado al abrir cada aviso.

El plan del Sprint 12 (`T4`) exige evaluar antes de cualquier integración push el soporte real en Android, iOS y navegador web —permisos, ciclo de vida del token, almacenamiento/rotación, retención, entregabilidad, costes, caducidad, deduplicación y límites del entorno local sin secretos externos— y prohíbe simular entregas del sistema operativo cuando no exista proveedor real aprobado.

## Alternativas evaluadas

1. **Expo Push Service (intermediario sobre FCM V1 en Android y APNs en iOS):**
   - _Cobertura:_ soporta Android e iOS nativos mediante development builds, pero **no cubre navegadores web** (donde se requiere Web Push W3C / VAPID independiente).
   - _Seguridad, costes y entorno:_ exige credenciales de producción externas (cuenta de servicio Firebase para FCM V1 y suscripción de pago al Apple Developer Program con clave `.p8` APNs), que no existen en el proyecto ni pueden versionarse en el repositorio o CI (`ADR-0014`). Tampoco ofrece acuerdo de nivel de servicio (SLA) institucional.
2. **Integración directa multi-canal (`FCM V1` + `APNs` + `Web Push RFC 8030 / VAPID RFC 8292`):**
   - _Cobertura:_ elimina el intermediario de Expo y añade soporte para navegadores de escritorio y Android, aunque en Safari/iOS exige PWA instalada en pantalla de inicio (iOS 16.4+) y solicitud bajo gesto explícito del usuario.
   - _Seguridad y entorno:_ requiere custodiar tres familias de claves criptográficas privadas y disponer de un dominio HTTPS institucional alojado que sigue fuera del alcance local actual.
3. **Motor transaccional de eventos idempotentes, bandeja privada autenticada in-app y registro seguro de dispositivos con hash SHA-256, manteniendo el canal push externo en estado `pending_provider` (opción elegida):**
   - _Cobertura:_ funciona de manera idéntica y verificable en Android, iOS y navegador web sobre Supabase local, conserva cada aviso relevante dentro de la aplicación (`HU-064.5`), aplica deduplicación estricta en servidor (`HU-064.4`) y prepara el registro/revocación de dispositivos sin fingir envíos del sistema operativo ni almacenar tokens en claro.

## Decisión

- **Canal push externo pendiente y prohibición de simular entregas del dispositivo (`T4`, `HU-064`):** no se adopta Expo Push ni claves VAPID/FCM/APNs ficticias en este incremento. El canal externo queda explícitamente identificado como `push_provider_unavailable`; en consecuencia, `HU-064` se mantiene abierta/pendiente de proveedor externo en el Product Backlog, mientras queda operativo todo el flujo autenticado de generación idempotente, filtrado, bandeja in-app y apertura directa.
- **Fuentes de eventos verificados y autorización estricta (`T7`, `HU-064.1`, `HU-064.3`):** solo generan eventos dos orígenes de servidor ya autenticados y auditados:
  1. **Publicación o actualización publicada de avisos oficiales (`NoticesService`):** evalúa cuentas con `notify_favorites = true` cuyos favoritos (`place`, `transit-stop`, `transit-line`) coincidan con `place_id` o `transit_line` del aviso (priorizando el motivo `favorites`), y cuentas con `notify_general_alerts = true` para alertas generales del campus.
  2. **Transición de estado o cambio de publicación en incidencias (`IncidentManagementService`):** evalúa exclusivamente al titular autenticado de la incidencia (`owner_id`, cuando es distinto del actor administrativo) si mantiene `notify_own_incidents = true`. Ninguna cuenta ajena recibe eventos sobre incidencias privadas de terceros.
- **Idempotencia por evento lógico y respeto al horario de silencio (`HU-063.2`, `HU-064.4`):** la tabla `unimovil.notification_events` impone `UNIQUE (user_id, event_key)` usando claves deterministas (`notice:<noticeId>:rev:<revision>` e `incident:<incidentId>:rev:<revision>`) con `ON CONFLICT DO NOTHING`. Si una cuenta coincide simultáneamente por favorito y por alerta general en la misma revisión de un aviso, recibe un único evento con motivo `favorites`. Cuando el evento ocurre dentro de la franja `quiet_hours` activa del usuario (evaluada en `Europe/Madrid`, incluyendo tramos nocturnos que cruzan medianoche como `22:00`–`08:00`), el evento se conserva en la bandeja in-app marcado con `delivery_status = 'suppressed_quiet_hours'` sin activar despacho externo.
- **Registro seguro de dispositivos, caducidad y revocación (`HU-007`, `HU-063.4`, `HU-090`):** la tabla `unimovil.notification_devices` registra por propietario (`user_id = auth.uid()` mediante RLS) el `installation_id` local, plataforma (`android` | `ios` | `web`), estado de permiso (`granted` | `denied` | `blocked` | `undetermined` | `unsupported`), marca `revoked_at` y caducidad automática a los `90` días (`expires_at`, máximo `10` instalaciones por cuenta). Si en el futuro o en pruebas se adjunta un token de suscripción, el servidor **nunca guarda, devuelve ni escribe en logs el token en claro**: calcula únicamente `token_sha256` y un sufijo enmascarado de `4` caracteres (`token_hint`). Si el permiso pasa a un estado distinto de `granted` o el usuario revoca el dispositivo, `revoked_at` se fija de inmediato e invalida `token_sha256`.
- **Retención acotada y borrado en cascada (`HU-006`, `HU-093`):** `notification_devices` y `notification_events` referencian `auth.users(id) ON DELETE CASCADE`, podan la bandeja a un máximo de `50` eventos por cuenta y se incluyen en el resumen de transparencia `GET /api/me/personal-data`.

## Consecuencias

- Se añade la migración `apps/api/drizzle/0009_notification_devices_and_events.sql`, contratos Zod en `packages/contracts/src/notifications.ts`, `NotificationEventsService` y `NotificationsController` en `apps/api/src/notifications/`, integración transaccional en `NoticesService` e `IncidentManagementService`, y la bandeja autenticada con sincronización de permisos y navegación directa en `apps/mobile/src/features/account/NotificationsInboxPanel.tsx` y `PreferencesPanel.tsx`.
- Para cerrar completamente `HU-064` con notificaciones nativas fuera de la app en un despliegue institucional futuro bastará conectar un adaptador de salida sobre `NotificationEventsService` cuando la UCM apruebe proveedor, dominio y custodia de secretos.

## Referencias

- [Plan del Sprint 12](../iterations/sprint-12/README.md)
- [HU-063 y HU-064](../requirements/user-stories/06-personalization-and-notifications.md) · [HU-006 y HU-007](../requirements/user-stories/01-account-access.md) · [HU-090–HU-093](../requirements/user-stories/08-security-privacy-and-quality.md)
- [ADR-0019 — Ciclo de vida de avisos oficiales](0019-official-notices-lifecycle-and-routing-bounds.md)
- [ADR-0022 — Aislamiento, sincronización y borrado personal](0022-personal-data-isolation-sync-and-deletion.md)
