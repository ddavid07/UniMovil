# ADR-0024: builds reproducibles, matriz de navegadores y CI nativa Android/iOS

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Decisores:** Equipo UniMovil
- **Relacionado con:** ADR-0002, ADR-0005, ADR-0006, ADR-0009, ADR-0010 y ADR-0011

## Contexto

[ADR-0006](0006-github-governance-and-ci.md) estableció el flujo de CI inicial con comprobaciones de formato, lint, tipos, pruebas automatizadas, compatibilidad Expo y exportación de bundles JavaScript (`export:android`, `export:ios` y `export:web`), aplazando los builds nativos completos hasta contar con capacidad y criterio de uso en CI. Por su parte, [ADR-0010](0010-public-web-client.md) y [ADR-0011](0011-public-web-client-and-map-renderer.md) limitaron la matriz web automatizada inicial a Chromium (`1280 × 800` y `390 × 844`, ampliada en Sprint 13 con reflow `320 × 640`).

El plan del [Sprint 13](../iterations/sprint-13/README.md) exige mantener builds reproducibles en todos los workspaces, ampliar la evidencia en la matriz de navegadores acordada, no prorrogar la excepción de validación iOS sin disponer de runner macOS/simulador y conservar evidencia sin secretos ni datos personales, manteniendo intactos los tres checks requeridos de protección de rama en `main`.

## Decisión

1. **Verificación reproducible de entorno, manifiestos y artefactos (`scripts/verify-reproducible-build.mjs`):**
   - Comprobar de forma automatizada la alineación de versión entre `.node-version` (`26.13.1`), `package.json` (`npm@11.20.0`), los workspaces (`apps/*`, `packages/contracts`) y `apps/mobile/app.json`.
   - Verificar que `.env.example` declara únicamente claves permitidas sin valores secretos en las variables privadas y cubre la configuración documentada para API, web y Expo.
   - Comprobar los invariantes de gobernanza en `.github/workflows/*.yml`: bloque `permissions` explícito, `timeout-minutes` por job, `concurrency` cuando aplica y acciones externas fijadas a commit SHA completo de 40 caracteres hexadecimales (sin etiquetas flotantes).
   - Comprobar los invariantes nativos de `apps/mobile/app.json` y, cuando existan carpetas nativas precompiladas (`apps/mobile/android`, `apps/mobile/ios`), validar que `AndroidManifest.xml` no introduce permisos prohibidos (`ACCESS_BACKGROUND_LOCATION`, `CAMERA`, `RECORD_AUDIO`) ni servicios de ubicación en segundo plano ([ADR-0009](0009-foreground-location-permissions.md)), y que `Info.plist` mantiene esquema `unimovil` e identificador de paquete coherente.
   - Fijar `EXPO_USE_METRO_REQUIRE=1` solo en la exportación web para estabilizar los identificadores de módulos. Comparar en CI los manifiestos de dos exportaciones consecutivas con el mismo entorno.
   - Emitir opcionalmente un manifiesto JSON determinista con hashes SHA-256 de los artefactos web/admin (`apps/mobile/dist`, `apps/admin/dist`) y metadatos sin rutas locales sensibles ni secretos.

2. **Matriz web reproducible (`scripts/test-web.mjs` y job paralelo en CI):**
   - Mantener `npm run test:web` sobre Chromium (`1280 × 800`, `390 × 844` y `320 × 640`) dentro del job obligatorio `Quality, platform bundles and web smoke test` para no ralentizar ni desestabilizar los checks obligatorios de `main`.
   - Parametrizar `scripts/test-web.mjs` mediante `--browsers` / `PLAYWRIGHT_BROWSERS` (`chromium`, `firefox`, `webkit`) y `--report` / `PLAYWRIGHT_REPORT_PATH` para generar informes JSON sanitizados de matriz multi-navegador (`npm run test:web:matrix`).
   - Ejecutar un job paralelo dedicado en `.github/workflows/ci.yml` (`Browser matrix smoke test (Firefox & WebKit)`) que verifica Firefox y WebKit sobre la exportación estática `apps/mobile/dist/` y publica el informe como artefacto de CI sin renombrar los tres contextos protegidos de `main`.

3. **Workflow de builds nativos limpios Android e iOS (`.github/workflows/native-builds.yml`):**
   - Configurar un workflow específico activado mediante `workflow_dispatch` y en cambios sobre `apps/mobile/**`, `packages/contracts/**` o scripts/workflows nativos:
     - **Android (`ubuntu-latest`):** JDK 17 + Android SDK, `expo prebuild --clean --platform android`, comprobación estricta de permisos en `AndroidManifest.xml` y compilación Gradle limpia (`./gradlew assembleDebug --no-daemon`) sin secretos de firma, publicando resumen sanitizado y metadatos/hashes de salida.
     - **iOS (`macos-latest`):** `expo prebuild --clean --platform ios`, resolución de CocoaPods, validación de `Info.plist` y compilación limpia para simulador iOS (`xcodebuild` con `-sdk iphonesimulator` y `CODE_SIGNING_ALLOWED=NO`), en modo Release, instalación y solicitud de arranque con `simctl`. Registrar el resultado del comando por separado de la prueba interactiva.
   - Distinguir explícitamente entre compilación nativa reproducible en runner/simulador (que valida plugins Expo, `MapLibre`, New Architecture, Gradle/Xcode y permisos nativos) y la ejecución interactiva en dispositivo o emulador con lectores de pantalla reales.

## Alternativas consideradas

- **Ejecutar compilación Gradle Android y Xcode macOS dentro de `Quality, platform bundles and web smoke test` en cada PR:** descartada por elevar el tiempo de ejecución (duración adicional por PR), consumir cuota de runners macOS en cambios únicamente documentales y arriesgar bloqueos en checks requeridos no relacionados.
- **Mantener únicamente `export:android` y `export:ios`:** descartada porque las exportaciones JavaScript Hermes no ejecutan `expo prebuild`, CocoaPods, Gradle ni validan `AndroidManifest.xml`/`Info.plist` reales, y el Sprint 13 requiere alternativa macOS/simulador verificable.
- **Referenciar acciones de GitHub mediante etiquetas cortas (`@v4`, `@v7`):** descartada por incumplir la política de fijación por SHA completo de [ADR-0006](0006-github-governance-and-ci.md).

## Consecuencias

- Los tres checks documentados en ADR-0006 (`Quality, platform bundles and web smoke test`, `Analyze TypeScript` y `Review dependency changes`) conservan su nombre sin modificar Settings del remoto.
- Los controles cubren las versiones declaradas, los permisos enumerados, las claves de la plantilla y las referencias de acciones. No garantizan la detección de todos los secretos.
- Las ejecuciones en `ubuntu-latest` y `macos-latest` producen artefactos de evidencia trazables y sin secretos para navegador (Chromium, Firefox, WebKit), web estática, admin, Android e iOS simulador, dejando documentado de forma separada el estado pendiente de prueba interactiva en dispositivo físico cuando aplique.

## Referencias

- [ADR-0005: toolchain y estándares de desarrollo](0005-toolchain-and-coding-standards.md)
- [ADR-0006: gobierno de GitHub, CI y dependencias](0006-github-governance-and-ci.md)
- [ADR-0010: cliente público web](0010-public-web-client.md)
- [ADR-0011: cliente web público y renderizadores cartográficos](0011-public-web-client-and-map-renderer.md)
- [Plan del Sprint 13](../iterations/sprint-13/README.md)
