# ADR-0023: bandeja de avisos y presentación local

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Decisores:** Equipo UniMovil
- **Relacionado con:** ADR-0002, ADR-0009, ADR-0010, ADR-0014, ADR-0015, ADR-0018, ADR-0019 y ADR-0022

## Contexto

`HU-007`, `HU-063` y `HU-064` requieren permisos separados, preferencias por categoría, horario de silencio y avisos vinculados a eventos reales, sin duplicados y con una forma de abrir el elemento relacionado. El producto también debe conservar un canal accesible cuando el navegador o el sistema operativo no concedan permiso.

La aplicación ofrece cliente web y clientes móviles. Un servicio remoto de push exigiría integrar y operar credenciales de plataforma; el canal de notificaciones de Expo no proporciona por sí mismo el mismo mecanismo para el navegador web. No se necesitan credenciales ni envío en segundo plano para que la persona consulte avisos dentro de UniMovil.

## Alternativas evaluadas

1. **Servicio push remoto común para móvil y web.** Expo Push facilitaría el envío remoto a aplicaciones nativas, pero requeriría credenciales externas y un canal web separado. FCM/APNs más Web Push cubriría las plataformas, a cambio de custodiar claves, mantener suscripciones y operar un endpoint público.
2. **Notificaciones del sistema solamente.** Depender de permisos y de la entrega del dispositivo dejaría sin canal a quien deniegue el permiso y no proporcionaría una bandeja sincronizada entre sesiones.
3. **Eventos autenticados persistentes, bandeja privada y presentación local/foreground opcional.** El servidor genera eventos a partir de cambios reales y autorizados; los clientes sincronizan el buzón y, si el permiso está concedido, muestran avisos locales recientes. Esta alternativa cubre web y móvil sin tokens ni credenciales de push.

## Decisión

- Se adopta la alternativa 3. No se envían notificaciones push remotas ni se promete entrega mientras la aplicación está cerrada o en segundo plano. Si en el futuro se necesita ese comportamiento, se evaluará mediante un ADR nuevo antes de integrar un proveedor.
- Los únicos eventos generadores del Sprint 12 son la publicación de un aviso oficial y una transición de estado de una incidencia propia. La generación se ejecuta en la misma transacción de servidor que registra el cambio y su auditoría.
- El servidor aplica las preferencias de categoría antes de crear cada evento: avisos generales, elementos favoritos o incidencias propias. `UNIQUE (user_id, event_key)` evita repetir el mismo evento lógico. Los avisos que cambian de revisión siguen una clave estable de publicación; las transiciones de una incidencia usan su revisión.
- El fanout del servidor consulta solo los campos de preferencias y las referencias de favoritos que necesita para seleccionar destinatarios. Las políticas `SELECT` de `unimovil_runtime` limitan este acceso a esas tablas; no se consulta directamente `auth.users`.
- La tabla `unimovil.personal_notifications` contiene solo la cuenta propietaria, categoría, tipo de evento, identificador público de destino y marcas de creación/lectura. RLS restringe consulta, lectura y borrado al propietario; la baja de cuenta elimina los eventos en cascada. El buzón retiene como máximo los 100 eventos más recientes por cuenta.
- El buzón sigue disponible aunque el permiso del dispositivo esté denegado o no exista. En móvil se solicita el permiso de notificaciones de forma explícita y se usa `expo-notifications` para presentar avisos locales al sincronizar el buzón en primer plano. En navegador se usa la Notification API mientras la aplicación está activa. Al tocar un aviso se abre el aviso o la incidencia pública correspondiente.
- El horario de silencio se evalúa en la hora local del dispositivo. Durante ese intervalo se conserva el evento en el buzón y se suprime su presentación local. Solo se presentan automáticamente eventos no leídos sincronizados durante los cinco minutos anteriores; un registro local de identificadores evita repetir una presentación.
- La presentación externa contiene un título y texto genéricos, no coordenadas, contenido privado de la incidencia, datos de perfil ni identificadores de sesión.

## Consecuencias

- Se añaden el servicio y los endpoints privados del buzón, la migración `0009_personal_notifications_inbox.sql`, la presentación en la cuenta y los adaptadores de permisos/navegación por plataforma.
- La entrega en segundo plano queda fuera del incremento; no se recopilan tokens de dispositivo ni se incorporan secretos de FCM, APNs, VAPID o Expo Push.
- La falta de permiso no elimina ni oculta los eventos persistidos. La persona puede consultarlos, marcarlos como leídos y vaciar su buzón desde su cuenta.
- La comprobación de exportaciones y pruebas JavaScript no demuestra el comportamiento de ejecución nativa; cada cierre de Sprint registra por separado la validación de Android e iOS.

## Referencias

- [Plan del Sprint 12](../iterations/sprint-12/README.md)
- [HU-007](../requirements/user-stories/01-account-access.md) · [HU-017](../requirements/user-stories/02-campus-map-search-and-places.md) · [HU-029](../requirements/user-stories/03-routes-and-transit.md) · [HU-061–HU-066](../requirements/user-stories/06-personalization-and-notifications.md)
- [ADR-0022 — Aislamiento, sincronización y borrado de información personal](0022-personal-data-isolation-sync-and-deletion.md)
- [Expo Notifications](https://docs.expo.dev/versions/latest/sdk/notifications/) · [Expo push notifications setup](https://docs.expo.dev/push-notifications/push-notifications-setup/) · [Web Notifications API](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API)
