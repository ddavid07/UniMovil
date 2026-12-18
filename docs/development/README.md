# Desarrollo local

## Requisitos

- Node.js `26.13.1` y npm `11.20.0`, fijados en la raíz del repositorio.
- Android Studio y Android SDK para compilar y ejecutar en Android.
- macOS con Xcode para compilar y ejecutar en iOS.
- Un dispositivo o emulador para comprobar la aplicación nativa.

## Instalación y ejecución

Desde la raíz del repositorio:

```bash
npm ci
npm run mobile:start
```

## Supabase, cuentas e incidencias

El API NestJS, Supabase Auth, PostgreSQL/PostGIS y Storage son necesarios para cuentas, favoritos, incidencias, avisos oficiales, catálogo/accesibilidad dinámicos, administración, transporte GTFS y personalización/notificaciones. El mapa y la búsqueda pública siguen disponibles sin iniciar sesión ni arrancar el API. El entorno local no usa datos reales.

```bash
npm ci
npm run supabase:start
npm run local:env
npm run db:setup-local
npm run db:seed-local
npm run api:dev
```

En otra terminal, inicia la app con `npm run web:start` o `npm run mobile:start`. El script `supabase:start` usa el CLI fijado en el lockfile y elige automáticamente Docker, Podman o el runtime nativo disponible. Si se utiliza el runtime nativo experimental, la falta de Docker se considera un riesgo aceptado del entorno local; `npm run supabase:stop` detiene el stack.

`npm run local:env` consulta las URLs y claves locales del CLI y crea `.env.local` ignorado por Git con permisos `0600`. No pegues sus valores en la documentación ni en el cliente. `.env.example` enumera las variables sin valores secretos. `WEB_APP_URL` fija el origen de los enlaces de confirmación y recuperación. La app Expo carga las variables públicas del archivo local al iniciarse.

Las migraciones de la aplicación se mantienen en Drizzle bajo `apps/api/drizzle/`; el CLI de Supabase no las duplica. `npm run db:setup-local` aplica las migraciones y configura el rol `unimovil_runtime` con privilegios limitados. `npm run db:seed-local` inserta una incidencia y un aviso sintéticos marcados como ejemplo, y siembra las categorías, lugares base (`campus-places.json`) y el snapshot inicial de transporte GTFS (`campus-transit.json`). No uses este seed como dato oficial del campus.

La verificación integrada requiere el stack local activo, migraciones aplicadas y `.env.local` generado:

```bash
npm run test:local-supabase
```

El comando crea y elimina cuentas de prueba, ejecuta el API temporalmente y comprueba registro/confirmación, sesión web, recuperación, favoritos, aislamiento RLS, incidencias, bucket privado, roles/transiciones/moderación de gestión, ciclo de vida de avisos, catálogo de categorías y lugares, certeza de accesibilidad, salud de conjuntos, gobierno de cuentas con protección del último administrador, auditoría administrativa, importación atómica GTFS y RBAC de transporte (Sprint 11), preferencias, rutas guardadas, historial y buzón de notificaciones con aislamiento por cuenta (Sprint 12), migración Drizzle sobre base poblada sin pérdida de datos (`HU-098.4`, Sprint 13) y borrado en cascada. El API local está en `http://127.0.0.1:3001/api`, la documentación OpenAPI en `/api/docs`, y Supabase Studio y Mailpit se exponen en los puertos que informa el CLI. No se configura un proyecto Supabase remoto.

## Panel administrativo (`apps/admin`)

El panel de gestión de incidencias, avisos, catálogo de campus, accesibilidad, salud de datos, cuentas/roles, auditoría y gestión/importación de transporte GTFS (Sprints 8–11, con pulido visual y accesibilidad en Sprint 14) es una aplicación separada con React, Vite y TypeScript conforme a [ADR-0002](../adr/0002-application-architecture-and-stack.md), [ADR-0020](../adr/0020-catalog-accessibility-health-and-account-governance.md) y [ADR-0021](../adr/0021-transit-management-and-gtfs-import.md). Utiliza la sesión web BFF (`credentials: 'include'`) mediante el proxy local `/api` hacia `http://127.0.0.1:3001` y no almacena tokens en el navegador.

```bash
npm run admin:dev
npm run admin:test
npm run admin:build
```

En local, el panel se sirve en `http://127.0.0.1:5173`. Para acceder a gestión de catálogo, incidencias, avisos, transporte/GTFS o estado de datos (`manager` o `admin`), o a la consulta de auditoría y administración de cuentas/roles (`admin`), el rol activo debe existir en `unimovil.account_roles` con `account_status = 'active'`; la relación UCM del perfil nunca concede permisos. `npm run db:seed-local` inicializa además las categorías y lugares base de `campus-places.json`, el snapshot GTFS base de `campus-transit.json` y los metadatos iniciales en `unimovil.catalog_data_sources`.

### Operación y mantenimiento del catálogo (`Sprint 10`)

- **Borrador, publicación y desactivación (`HU-070`, `HU-071`):** crear o editar una categoría o lugar actualiza la copia de trabajo e incrementa `revision` sin alterar la proyección pública (`published_snapshot`) hasta pulsar **Publicar**. Para retirar una categoría en uso (`409 CATEGORY_IN_USE`), primero reasigna o desactiva con motivo sus lugares activos; tampoco puede publicarse un lugar cuya categoría no esté publicada (`409 CATEGORY_INACTIVE`).
- **Fuentes y certeza de accesibilidad (`HU-073`):** todo recurso nuevo comienza como `unknown`. Pasar a `confirmed` requiere `evidenceReference` y una fuente revisada distinta de `community_osm` (`OSM_INSUFFICIENT_FOR_CONFIRMED`). El estado `affected` exige resumen y vigencia comprobable (`restrictionExpiresAt`); la revisión de gestión UniMovil no constituye certificación institucional de la UCM.
- **Vigencia y salud de conjuntos (`HU-075`):** los lugares vencen a los 365 días desde `checkedAt` y los recursos de accesibilidad a los 90 días (o antes si `sourceExpiresAt` / `restrictionExpiresAt` es menor). Al vencer, el lugar conserva visibilidad con advertencia de antigüedad y el atributo de accesibilidad se degrada automáticamente a `unknown` sin inferir que esté disponible ni resuelto. Los errores de sincronización quedan restringidos a **Estado de datos** en `apps/admin`.
- **Cuentas, roles y último administrador (`HU-076`):** solo `admin` consulta `/admin/accounts` o cambia roles (`user`, `manager`, `admin`) y estados (`active`, `blocked`, `deactivated` con motivo obligatorio y efecto inmediato en `RolesGuard`). El servidor bloquea de forma transaccional retirar o inactivar al último `admin` activo (`409 LAST_ADMIN_PROTECTED`); antes debe promoverse y verificarse otro administrador activo.

## Cliente público web

El cliente público usa Expo Web/React Native Web con Leaflet en navegador y MapLibre en móvil, conforme a [ADR-0011](../adr/0011-public-web-client-and-map-renderer.md). La web ofrece mapa, búsqueda, filtros, servicios cercanos, rutas peatonales, consulta de transporte, recursos de accesibilidad, avisos oficiales, incidencias, cuenta/personalización/notificaciones y ayuda (`/help`), manteniendo lista textual y atribución. La aplicación administrativa es independiente.

```bash
npm run web:start
```

El cliente web local se sirve por defecto en `http://localhost:8081` mientras Expo siga ejecutándose.

Para exportar la web y ejecutar su comprobación de navegador (instala Chromium una vez; `test:web:matrix` requiere además Firefox y WebKit):

```bash
npm run export:web
npx playwright install chromium
npm run test:web
# Opcional: matriz multi-navegador (Chromium, Firefox y WebKit)
npx playwright install firefox webkit
npm run test:web:matrix
```

`export:web` genera el sitio estático en `apps/mobile/dist/`. `test:web` sirve esa exportación y comprueba con Chromium (o con `--browsers chromium,firefox,webkit`) la búsqueda de lugares, el orden de múltiples categorías dinámicas publicadas, los avisos de revisión pendiente en lugares y recursos de accesibilidad, una ruta peatonal con indicaciones, una línea y parada compartida de autobús, los horarios o su estado vacío, el reflow `320 × 640`, la ampliación de texto al `200 %` (`checkDoubledText`), la navegación con teclado, `/incidents`, `/notices` con marcador, `/account`, `/reset-password`, `/help` (preguntas frecuentes, versión instalada y notas de versión empaquetadas) y las ventanas de escritorio (1280 × 800), estrecha (390 × 844) y `320 × 640`. Bloquea las peticiones a teselas OSM para que la prueba no genere tráfico contra el servicio público y admite `--report <ruta>` para exportar evidencia JSON sin secretos. CI ejecuta Chromium en el check obligatorio y Firefox/WebKit en un job paralelo (`web-browser-matrix`), conforme a [ADR-0024](../adr/0024-reproducible-builds-browser-matrix-and-native-ci.md). La matriz automatizada no sustituye pruebas manuales completas con lectores de pantalla.

Para validar la navegación de administración, ejecuta `npm run admin:build` y `npm run test:admin-web` con Chromium instalado. Playwright intercepta las solicitudes y simula tres roles locales. Consulta la [matriz de comprobaciones de teclado y texto ampliado](../iterations/sprint-14/verification.md).

La ubicación del navegador es opcional y solo se solicita tras una acción explícita. Si se deniega, la consulta manual sigue disponible. En web se usa el agente normal del navegador para solicitar teselas OSM.

MapLibre React Native requiere código nativo y no funciona en Expo Go. Para generar y ejecutar un development build:

```bash
npm run mobile:android
npm run mobile:ios
```

El comando de iOS debe ejecutarse en macOS con Xcode instalado; en CI existe además el workflow `.github/workflows/native-builds.yml` para ejecutar compilación limpia Android Gradle (`ubuntu-latest`) y simulador iOS Xcode (`macos-latest`) con recogida de evidencia sanitizada (`scripts/collect-native-evidence.mjs`). Los directorios nativos se generan mediante Expo y no se versionan; la configuración se conserva en `apps/mobile/app.json`.

## Comprobaciones locales

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:scripts
npm test
npm run api:test
npm run admin:test
npm run check:expo
npm run export:android
npm run export:ios
npm run export:web
npm run admin:build
npm run build:verify -- --require-dist
npm run test:web
npm run test:admin-web
```

`build:verify` comprueba versiones alineadas (`.node-version`, `packageManager` y workspaces), plantilla `.env.example` sin secretos, gobernanza SHA-pinned de `.github/workflows/*.yml`, permisos declarados en `app.json` y hashes SHA-256 reproducibles de `apps/mobile/dist` y `apps/admin/dist`. Tras `expo prebuild`, usa `--check-native android` o `--check-native ios` para exigir y revisar el manifiesto correspondiente. Las exportaciones JavaScript siguen sin sustituir la compilación ni las pruebas nativas en dispositivo o emulador.

## Aplicación móvil

- Las rutas de Expo Router están en `apps/mobile/src/app/`.
- La pantalla inicial vive en `apps/mobile/src/features/campus/`.
- El catálogo y la búsqueda local están en `apps/mobile/src/features/campus/`.
- El proyecto no necesita una cuenta, acceso a la ubicación, API ni base de datos para consultar el mapa y buscar lugares.
- Para conectar el **emulador** Android con servicios locales, el código de cliente (`api-config.ts` y `supabase-client.ts`) resuelve `localhost`/`127.0.0.1` hacia `10.0.2.2` en tiempo de ejecución (no aplica automáticamente a un dispositivo físico); no cambies las URLs del API a una dirección pública.
- El mapa base usa teselas raster estándar de OpenStreetMap con identificación de aplicación y atribución visibles. Su uso se limita a navegación interactiva de bajo volumen; no se descargan ni precargan teselas. Consulta el [ADR-0007](../adr/0007-development-basemap-provider.md) y la política del servicio antes de reutilizarlo.
- El catálogo, las redes peatonales, el horario EMT y sus atribuciones se describen en [fuentes de datos](data-sources.md).
- El cálculo peatonal local, sus límites y la generación del grafo están en [ADR-0012](../adr/0012-campus-pedestrian-routing.md).
- El horario programado EMT y la ruta directa con tramos a pie están en [ADR-0013](../adr/0013-emt-gtfs-and-transit-routing.md); no son datos de llegada en tiempo real.
- La referencia visual vigente (paleta AA, tipografía mínima `12 px`, elevaciones y primitivos implantados en el Sprint 14) está en la [guía de tokens de diseño y criterios visuales AA](ui-design-tokens.md).
- Las notas de la versión candidata `0.1.0`, la revisión de licencias/dependencias y los límites operativos están en [notas de versión y preparación](release-notes.md).

## Ubicación en primer plano

`expo-location` se instala en `apps/mobile/` con la versión compatible con el SDK Expo del proyecto. El config plugin de `app.json` declara el texto de uso de iOS y desactiva permisos y servicios de ubicación en segundo plano. Los permisos de ubicación del manifiesto Android generado deben limitarse a `ACCESS_COARSE_LOCATION` y `ACCESS_FINE_LOCATION`; no debe incluir `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE` ni `FOREGROUND_SERVICE_LOCATION` para este flujo.

La persona inicia la consulta desde el control del mapa. La pantalla explica el uso y el posible conocimiento del área visible por el proveedor de teselas antes de solicitar el permiso del sistema. La consulta es puntual, solicita precisión equilibrada y mantiene las coordenadas en memoria; si falla o no responde en 15 segundos, se ofrece un estado recuperable y reintento. No añade una petición directa de ubicación a APIs ni telemetría.

Después de cambiar `app.json` o una dependencia nativa, regenera el proyecto Android y reconstruye el development build:

```bash
cd apps/mobile
npx expo prebuild --platform android
npx expo run:android
```

Comprueba el manifiesto de `apps/mobile/android/app/src/main/AndroidManifest.xml` y prueba en el dispositivo la concesión y denegación del permiso, la ubicación desactivada y la consulta disponible. El proyecto Android se genera y se ignora en Git; conserva su configuración en `app.json`.

La validación nativa iOS no se sustituye por `npx expo export --platform ios`: el export solo comprueba el bundle JavaScript. En ausencia de macOS/Xcode local, el workflow `.github/workflows/native-builds.yml` (`ADR-0024`) ejecuta la compilación y arranque en simulador iOS (`macos-latest`), mientras que las pruebas interactivas en dispositivos físicos (incluido VoiceOver y TalkBack) se registran por separado en cada plan de Sprint.
