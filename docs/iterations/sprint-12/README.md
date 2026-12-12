# Sprint 12 — preferencias, rutas guardadas y notificaciones

- **Estado:** Cerrado el 12/12/2026. El incremento está integrado en `main` mediante merge commit de la [PR #109](https://github.com/ddavid07/UniMovil/pull/109) (`5237557`); los tres checks requeridos pasaron, incluida la integración con Supabase local. El Product Owner acepta el alcance funcional. [ADR-0022](../../adr/0022-personal-data-isolation-sync-and-deletion.md) y [ADR-0023](../../adr/0023-in-app-notifications-and-local-presentation.md) fijan las decisiones de datos y notificaciones. No se ejecutaron pruebas nativas Android/iOS; la excepción y el riesgo residual quedan registrados en este plan.

## Sprint Goal y valor

### Sprint Goal

Una persona puede conservar de forma privada sus preferencias y rutas, compartir un enlace que no revele sus datos personales y recibir avisos seleccionados sin duplicados ni notificaciones fuera de sus permisos.

## Sprint Backlog

### Historias candidatas

| ID     | Historia                                                                                                                 | Resultado esperado                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| HU-007 | [Gestionar permisos del dispositivo](../../requirements/user-stories/01-account-access.md)                               | Permisos de ubicación y notificaciones explicados y controlables por separado; revocación del sistema atendida. |
| HU-017 | [Compartir un lugar o ubicación](../../requirements/user-stories/02-campus-map-search-and-places.md)                     | Enlace estable a contenido público sin coordenadas o datos privados del usuario.                                |
| HU-029 | [Guardar rutas habituales](../../requirements/user-stories/03-routes-and-transit.md)                                     | Crear, editar, repetir y borrar rutas asociadas a la cuenta, sin ubicación continua.                            |
| HU-061 | [Consultar búsquedas y rutas recientes](../../requirements/user-stories/06-personalization-and-notifications.md)         | Historial privado, editable/borrable según preferencia y política aprobada.                                     |
| HU-062 | [Configurar preferencias de movilidad](../../requirements/user-stories/06-personalization-and-notifications.md)          | Preferencias privadas que orientan el orden, no impiden alternativas disponibles.                               |
| HU-063 | [Configurar notificaciones](../../requirements/user-stories/06-personalization-and-notifications.md)                     | Categorías y horario de silencio coordinados con las preferencias y permisos del dispositivo.                   |
| HU-064 | [Recibir una notificación relevante](../../requirements/user-stories/06-personalization-and-notifications.md)            | Aviso vinculado a evento existente, sin duplicados y con destino funcional.                                     |
| HU-065 | [Cambiar idioma y preferencias de presentación](../../requirements/user-stories/06-personalization-and-notifications.md) | Idioma/unidades aplicados consistentemente en pantallas soportadas.                                             |
| HU-066 | [Compartir una ruta](../../requirements/user-stories/06-personalization-and-notifications.md)                            | Enlace de origen/destino/modo con recálculo y protección de identidad/historial.                                |

HU-060 se resuelve en el Sprint 6 y es una dependencia de integración. HU-040 mantiene sus preferencias específicas de accesibilidad separadas de las preferencias generales HU-062.

## Alcance, decisiones y dependencias

### Cliente público web

Las rutas/enlaces compartidos, preferencias, historial y favoritos disponibles para una cuenta tienen la experiencia web correspondiente, con sesión protegida según el Sprint 6. HU-064 usa la Notification API solo mientras la aplicación web está activa; el buzón de la cuenta permanece disponible aunque el navegador no soporte notificaciones o el permiso se deniegue.

### Puertas de entrada y alcance

- Requiere cuenta/controles del Sprint 6, avisos del Sprint 9 y datos/catálogos de los Sprints 10–11.
- Refinar permisos separados de ubicación/notificaciones, conservación y borrado del historial, campos incluidos en enlaces, idioma base, unidades y origen de cada evento notificable.
- [ADR-0023](../../adr/0023-in-app-notifications-and-local-presentation.md) compara push remoto, notificaciones del sistema solamente y buzón persistente con presentación local/foreground; se adopta esta última alternativa y no se fingen entregas en segundo plano.
- Si no existe permiso o compatibilidad de notificaciones en el dispositivo, el evento permanece consultable en el buzón autenticado.
- Los enlaces compartidos solo contienen identificadores públicos y datos mínimos necesarios; no contienen token de sesión, historial, perfil ni coordenadas precisas no seleccionadas explícitamente.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                           |
| ------------- | ---------------------------------------------------------------------------------------- |
| Product Owner | Validar qué eventos son útiles y qué información puede incluir cada enlace/notificación. |
| Scrum Master  | Exponer dependencias de proveedor, permisos y calendario de contenido.                   |
| Developers    | Mantener aislamiento, sincronización y borrado de la información personal.               |
| Developers    | Implementar preferencias, enlaces, traducciones y estados de permiso en móvil y web.     |
| Developers    | Generar eventos idempotentes desde cambios autorizados y mantener la bandeja privada.    |
| Developers    | Probar exposición de datos y accesibilidad en todos los flujos.                          |

## Plan inicial y seguimiento

### Plan de trabajo

| ID  | Actividad y entregable                                                                                                                                   | Depende de          | Área funcional           | Estado del corte actual                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Refinar reglas de historial, preferencia, rutas guardadas, consentimiento, enlaces y mensajes de notificación.                                           | Historias; S6/S9–11 | PO + Developers          | Completada: reglas, criterios, límites y criterios de aceptación documentados en ADR-0022/0023 y este plan.                                                                                                                                                                                                                           |
| T2  | Definir esquema privado para preferencias/historial y política de retención, sincronización, borrado y recuperación.                                     | T1, privacidad      | API/datos                | Completada: migraciones `0008` y `0009`, RLS por propietario, revisión optimista, cascada de cuenta, rutas `50`, historial `30` y avisos `100`.                                                                                                                                                                                       |
| T3  | Diseñar formato/versionado de enlaces y resolver identificadores sin exponer datos de sesión o ubicación privada.                                        | T1                  | Móvil/deep links         | Completada: contrato `v=1` con lista blanca y validación en `packages/contracts/src/personalization.ts`; los clientes recalculan rutas con los datos vigentes.                                                                                                                                                                        |
| T4  | Comparar proveedores y eventos de notificación en móvil/web, aceptar ADR e implementar permisos opt-in y presentación local.                             | T1, eventos del S9  | Arquitectura + seguridad | Completada según [ADR-0023](../../adr/0023-in-app-notifications-and-local-presentation.md): eventos y buzón privados, permisos explícitos y presentación local/foreground; sin tokens ni push remoto.                                                                                                                                 |
| T5  | Implementar CRUD/sincronización de rutas y preferencias, lista de recientes y eliminación individual/total, con endpoints privados y vistas móvil/web.   | T2                  | API + clientes           | Completada: API `/api/me/*`, preferencias, rutas guardadas, historial y buzón; UI en `PreferencesProvider`, `PreferencesPanel`, `SavedRoutesHistoryPanel`, `NotificationInboxPanel` y `RoutePlanner`.                                                                                                                                 |
| T6  | Implementar enlaces universales/web, validación/recalculo de ruta y fallback si destino o camino han cambiado, sin exponer datos de cuenta.              | T3, motor de rutas  | Móvil + web              | Completada: compartir lugar/ruta `v=1`, entrada web/móvil, recálculo con el grafo vigente y aviso si un extremo ya no está disponible.                                                                                                                                                                                                |
| T7  | Implementar preferencias de categorías, horario de silencio y deduplicación en superficies compatibles; enlazar avisos/incidencias autorizados al abrir. | T4, eventos válidos | API + clientes           | Completada: eventos transaccionales desde publicación de avisos y transición de incidencias propias, unicidad por evento, silencio y destino de navegación validado.                                                                                                                                                                  |
| T8  | Aplicar idioma y unidades a todas las pantallas móviles y web del alcance y revisar traducciones incompletas.                                            | T1                  | Clientes                 | Completada en las superficies refinadas: catálogo tipado `es`/`en`, unidades y hora, almacenamiento local sin sesión y prueba de paridad del catálogo.                                                                                                                                                                                |
| T9  | Probar privacidad, borrado, sincronización, enlaces alterados, permisos denegados, duplicados, expiración y preferencias no disponibles.                 | T5–T8               | Calidad/seguridad        | Completada en CI de PR #109: Jest 32/32 suites y 138/138 pruebas; API 20 suites y 77 pruebas; administración 7 suites y 22 pruebas; migraciones e integración Supabase, compatibilidad Expo, exportaciones JavaScript Android/iOS, exportación web y smoke Chromium pasaron. No se hicieron builds, instalaciones ni pruebas nativas. |
| T10 | Actualizar historias, ADR, privacidad, enlaces, guía y backlog; validar CI y los clientes web/móvil.                                                     | T9                  | Documentación/calidad    | Completada: ADR, backlog, plan, riesgos, catálogo funcional, guía RTF, trazabilidad, memoria e índices quedan sincronizados con el incremento integrado y sus evidencias. La aceptación del Product Owner consta en este resultado; no se registra una retrospectiva no celebrada.                                                    |

### Archivos previstos

`apps/mobile/src/features/` y el cliente web público para preferencias, rutas, enlaces, idioma y buzón; `apps/api/src/account/` para operaciones privadas y eventos; `packages/contracts/` para esquemas; `apps/api/drizzle/0009_personal_notifications_inbox.sql` para el buzón privado.

## Riesgos y respuestas

| Riesgo                                                                          | Probabilidad / impacto | Mitigación y respuesta                                                                                                                                                                                    | Seguimiento     |
| ------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Enlace revela datos privados o deja de funcionar                                | Media / Alta           | Allowlist de campos, formato versionado, validación del servidor y pruebas con enlace manipulado.                                                                                                         | Seguridad       |
| Presentación local se repite o ignora horario de silencio                       | Media / Alta           | Preferencia aplicada en servidor, deduplicación por evento/cliente y pruebas de horario y permiso.                                                                                                        | API + clientes  |
| Evento se genera para una cuenta o una categoría no autorizada                  | Media / Alta           | Filtrar en servidor por propietario, categoría y favorito; probar aislamiento entre cuentas.                                                                                                              | API + datos     |
| Historial personal se conserva sin propósito                                    | Media / Alta           | Definir minimización/retención, ofrecer borrado y excluir ubicación continua.                                                                                                                             | PO + privacidad |
| Localización/traducción incompleta presenta texto roto                          | Media / Media          | Catálogo de mensajes, detección en pruebas y mantener español como idioma base.                                                                                                                           | Móvil + calidad |
| No detectar defectos de permisos/notificaciones en runtime nativo Android o iOS | Media / Alta           | Mantener pruebas automatizadas y exportaciones; verificar instalación, permisos y navegación en cada plataforma antes de publicar una versión nativa. El Product Owner acepta el riesgo para este cierre. | Calidad + PO    |

## Verificación, documentación y Definition of Done

### Pruebas y Definition of Done

Las pruebas API verifican aislamiento, idempotencia, origen de eventos y eliminación; las pruebas cliente cubren enlaces, permisos, horario de silencio, bandeja, navegación, lector de pantalla y presentación; la integración local cubre RLS, eventos de avisos/incidencias y borrado. Las exportaciones JavaScript y smoke web verifican los paquetes web y multiplataforma, pero no sustituyen la ejecución nativa.

DoD: historias y criterios satisfechos en el alcance aprobado, cambios integrados, pruebas automatizadas y CI requeridas en verde, datos privados aislados, accesibilidad revisada y documentación sincronizada. El Product Owner aceptó el incremento el 12/12/2026. La PR #109 pasó `Quality, platform bundles and web smoke test`, `Analyze TypeScript` y `Review dependency changes`, y se integró mediante merge commit `5237557`.

## Incremento y estado de cierre

- **Incremento:** preferencias de presentación/movilidad/notificaciones sincronizadas, rutas e historial privados, enlaces públicos versionados, permisos independientes, catálogo español/inglés, eventos de aviso idempotentes y buzón privado con presentación local opcional.
- **Validación nativa pendiente:** no se ejecutaron builds nativos, instalaciones ni pruebas manuales en dispositivos/emuladores Android o iOS. La excepción queda aceptada para este Sprint; antes de una publicación nativa deberá verificarse la instalación y los flujos de permisos/notificación en cada plataforma. Las exportaciones JavaScript y el smoke web no prueban el runtime nativo.
- **CI:** pasaron los tres checks requeridos, incluido el job `Quality, platform bundles and web smoke test` con migraciones y pruebas e2e Supabase, exportaciones Android/iOS/web y smoke test Chromium. La exportación JavaScript iOS no se considera validación nativa.
- **Retrospectiva:** no consta registro de una retrospectiva de este Sprint. La acción M-02 de la RTF del Grupo 6 se evaluará en una retrospectiva real; no se crea un acta retroactiva.
- **Riesgo residual:** la fila de validación nativa de la tabla anterior registra la excepción aceptada para este Sprint, siguiendo el criterio de los cierres de los Sprints 10 y 11.

### Aceptación del Product Owner

El 12/12/2026, el Product Owner, Daniel David (`ddavid07`), revisó el incremento integrado y la evidencia de CI y acepta el alcance refinado de HU-007, HU-017, HU-029, HU-061–066 y HU-092, además de la ampliación de HU-093. Esta anotación registra una decisión de aceptación; no se presenta como acta de una reunión celebrada.
