# Sprint 14 — pulido visual, tokens de diseño y accesibilidad AA

- **Estado:** La base visual 14.1 se integró mediante las PR #126 y #127. El mapa y el buscador (14.2) se integraron en [#129](https://github.com/ddavid07/UniMovil/pull/129) y las pantallas secundarias (14.3) en [#130](https://github.com/ddavid07/UniMovil/pull/130). La administración y las pruebas de 14.4 se integraron en [#131](https://github.com/ddavid07/UniMovil/pull/131) (`04b1954`). Quedan pendientes la revisión de accesibilidad en dispositivos y la validación del Product Owner. HU-100 conserva el estado de propuesta. Consulta las [pruebas y límites de la validación](verification.md).

## Sprint Goal y valor

### Sprint Goal

Unificar el sistema visual de UniMovil hacia una interfaz cartográfica más limpia, legible y coherente con la identidad de la UCM, corrigiendo los contrastes y riesgos de reflow pendientes de WCAG 2.2 AA (`HU-095`) sin alterar el mapa base OSM (`ADR-0007`), los contratos ni la lógica de negocio.

## Sprint Backlog

### Historias candidatas

| ID     | Historia                                                                                                               | Resultado esperado                                                                                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HU-095 | [Utilizar una interfaz accesible](../../requirements/user-stories/08-security-privacy-and-quality.md)                  | Corregir contrastes pendientes (marcadores web, inicial seleccionada en resultados, bordes de control `>= 3:1`), diferenciación no cromática, suelo `>= 12 px`, reflow a `320 px` y ampliación al `200 %`.                            |
| HU-010 | [Consultar el mapa del campus](../../requirements/user-stories/02-campus-map-search-and-places.md)                     | Refinamiento visual: perímetro del campus más ligero (`fillOpacity` `0,03–0,04`), paridad visual de rutas y marcadores Web/Nativo, ficha de lugar seleccionada con acceso rápido «Cómo llegar» y atribución OSM visible (`ADR-0007`). |
| HU-099 | [Consultar UniMovil desde un navegador web](../../requirements/user-stories/09-public-web-client.md)                   | Refinamiento visual: cabecera adaptable a `320 px`, buscador y chips limpios, lista de resultados sin truncado agresivo y coherencia móvil-escritorio.                                                                                |
| HU-100 | [Utilizar una interfaz visualmente coherente y clara](../../requirements/user-stories/10-visual-consistency-and-ux.md) | Propuesta pendiente de validación del PO: adopción de tokens, primitivos base ligeros, unificación de pantallas secundarias (`NoticesScreen`, `AccountScreen`, `IncidentsScreen`) y pulido de `apps/admin`.                           |

## Alcance, decisiones y dependencias

### Condiciones de entrada

- Cierre del Sprint 13 o corte base estable integrado en `main`.
- Decisión del Product Owner sobre la incorporación de `HU-100` y los refinamientos visuales de `HU-010` y `HU-099`.
- Entorno de CI y Chromium disponibles para ejecutar `test:ci` y `test:web`.

### Incluye

- Ampliación de `apps/mobile/src/shared/theme.ts` con tokens de color AA, tipografía (`>= 12 px`), espaciado, radios y 3 niveles de elevación manteniendo los alias existentes.
- Creación de 5 primitivos base ligeros en `apps/mobile/src/shared/ui/` (`SurfaceCard`, `ActionButton`, `FilterChip`, `CollapsibleSection`, `ScreenShell`), ajustes de foco en `apps/mobile/src/styles/web.css` y renovación visual de `StateBanner` en `apps/mobile/src/shared/errors/index.tsx`.
- Pulido visual del mapa (`CampusMap.tsx`, `LeafletCampusMap.web.tsx`, `leaflet.css`), pantalla principal (`CampusScreen.tsx`), buscador (`PlaceSearch.tsx`), filtros (`PlaceCategoryFilters.tsx`), resultados (`PlaceResults.tsx`) y atribución (`MapAttribution.tsx`).
- Homogeneización de paneles de herramientas (`RoutePlanner.tsx`, `TransitPanel.tsx`, `NearbyPlaces.tsx`, `MobilityResourcesPanel.tsx`) y pantallas secundarias (`NoticesScreen.tsx`, `AccountScreen.tsx`, `PreferencesPanel.tsx`, `SavedRoutesHistoryPanel.tsx`, `NotificationInboxPanel.tsx`, `IncidentsScreen.tsx`).
- Unificación visual del panel administrativo en `apps/admin/src/styles.css` y `apps/admin/src/App.tsx` replicando los tokens semánticos mediante variables CSS.

### No incluye

- Sustituir OpenStreetMap, cambiar de proveedor de teselas o añadir precarga/caché offline del mapa base (`ADR-0007`).
- Cambiar MapLibre React Native o Leaflet (`ADR-0011`).
- Incorporar librerías UI externas pesadas o fuentes tipográficas externas.
- Implementar un panel inferior con gestos complejos arrastrables ni animaciones avanzadas.
- Implementar modo oscuro (`dark mode`).
- Reescribir estructuralmente `CampusScreen.tsx`, `_layout.tsx` o `_layout.web.tsx`, ni modificar lógica de dominio, backend, API, migraciones o contratos (`packages/contracts`).

### Decisiones aplicables

- `ADR-0002`, `ADR-0006`, `ADR-0007`, `ADR-0010`, `ADR-0011` y la [guía de tokens de diseño y criterios visuales AA](../../development/ui-design-tokens.md). No se crea ningún ADR nuevo porque no se altera la arquitectura ni se modifican decisiones vigentes.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Product Owner | Decidir la prioridad e inclusión de `HU-100`, validar los refinamientos visuales y aceptar el incremento en Sprint Review.         |
| Scrum Master  | Facilitar la coordinación entre cortes pequeños, vigilar impedimentos y asegurar que la validación de accesibilidad no se omita.   |
| Developers    | Implementar las PRs incrementales conservando contratos, `testID` y roles accesibles, y verificar `test:ci`, `test:web` y teclado. |

## Plan inicial y seguimiento

### Responsabilidades y tareas

| ID  | Actividad y entregable                                                                                                                                   | Depende de       | Área funcional        | Estado                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------- | ----------------------------------------- |
| T1  | Validación del alcance con el PO (`HU-095`, `HU-100`, refinamientos de `HU-010`/`HU-099`) y definición de matriz de comprobación `320 px` y `200 %`.     | Cierre Sprint 13 | PO + equipo           | Pendiente                                 |
| T2  | Ampliar `theme.ts` con tokens AA, crear primitivos en `apps/mobile/src/shared/ui/`, ajustar `:focus-visible` en `web.css` y renovar `StateBanner`.       | T1               | Sistema visual        | Integrada (#126 y #127)                   |
| T3  | Suavizar perímetro del campus, unificar ruta peatonal y pines Web/Nativo, y diferenciar forma y símbolo de incidencias y avisos en mapa.                 | T2, ADR-0007     | Cartografía           | Integrada en #129                         |
| T4  | Pulir cabecera a `320 px`, buscador, filtros, ficha de lugar con acceso «Cómo llegar», lista `PlaceResults` (contraste AA) y `MapAttribution`.           | T2, T3           | Mapa y búsqueda       | Integrada en #129                         |
| T5  | Aplicar primitivos y suelo tipográfico `>= 12 px` en `RoutePlanner`, `TransitPanel`, `NearbyPlaces` y `MobilityResourcesPanel`.                          | T2               | Rutas y transporte    | Integrada en #130                         |
| T6  | Unificar `NoticesScreen`, `AccountScreen`, `PreferencesPanel`, `SavedRoutesHistoryPanel`, `NotificationInboxPanel` («Sin leer») e `IncidentsScreen`.     | T2               | Pantallas secundarias | Integrada en #130                         |
| T7  | Alinear variables CSS AA, bordes de control `>= 3:1` y navegación adaptable en `apps/admin/src/styles.css` y `App.tsx`.                                  | T1               | Administración        | Integrada en #131                         |
| T8  | Ejecutar verificación transversal (`format:check`, `lint`, `typecheck`, `test:ci`, `admin:test`, `admin:build`, `export:web`, `test:web`, teclado/a11y). | T4–T7            | Calidad               | Parcial, ver [evidencia](verification.md) |

### Desglose de PRs ordenados

1. **PR 14.1 (`feat/sprint-14-design-tokens`) — Tokens AA, primitivos base y `StateBanner` (integrado en #126 y #127):** cubre `T2` en `apps/mobile/src/shared/theme.ts`, los 5 primitivos + barrel + pruebas en `apps/mobile/src/shared/ui/` (`SurfaceCard.tsx`, `ActionButton.tsx`, `FilterChip.tsx`, `CollapsibleSection.tsx`, `ScreenShell.tsx`, `index.ts`, `ui-primitives.test.tsx`), `apps/mobile/src/styles/web.css` y `apps/mobile/src/shared/errors/` (`index.tsx`, `states.test.tsx`).
2. **PR 14.2 (`codex/sprint-14-campus-map-refresh`) — Experiencia cartográfica, buscador, ficha de lugar y resultados (integrado en #129):** cubre `T3` y `T4` en `CampusMap.tsx`, `LeafletCampusMap.web.tsx`, `leaflet.css`, `CampusScreen.tsx`, `PlaceSearch.tsx`, `PlaceCategoryFilters.tsx`, `PlaceResults.tsx` y `MapAttribution.tsx`.
3. **PR 14.3 (`codex/sprint-14-mobile-consistency`) — Paneles de herramientas y coherencia de pantallas secundarias (integrado en #130):** cubre `T5` y `T6` en los paneles de ruta/transporte/accesibilidad y en Avisos, Cuenta e Incidencias.
4. **PR 14.4 (`codex/sprint-14-admin-refresh`) — Pulido visual del Panel de Administración (integrado en #131):** cubre `T7` de forma independiente en `apps/admin/src/styles.css` y `apps/admin/src/App.tsx`.

## Riesgos y respuestas

| Riesgo                                                             | Probabilidad / impacto | Prevención, seguimiento y respuesta                                                                                             |
| ------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Regresiones en selectores o expectativas de `test:ci` / `test:web` | Media / Media          | Conservar intactos `testID`, `accessibilityRole`, `accessibilityLabel` y textos funcionales; ejecutar suites tras cada PR.      |
| Solapamiento o foco oculto a `320 px` o ampliación al `200 %`      | Media / Alta           | Evitar alturas fijas en textos/contadores, usar `flexWrap` seguro y añadir comprobaciones de `320 px` y `200 %` en `test:web`.  |
| Pérdida de visibilidad de atribución OSM o datos de procedencia    | Baja / Alta            | Mantener `MapAttribution` siempre visible y conservar fuente, licencia y fecha de comprobación en un bloque secundario legible. |
| Deriva hacia refactor estructural de `CampusScreen.tsx`            | Media / Media          | Limitar el alcance a estilos, tokens y primitivos UI sin mover lógica de estado ni dividir hooks en este Sprint.                |
| Ausencia de entorno nativo Android/iOS para validación visual      | Media / Media          | Verificar exportaciones nativas y registrar explícitamente cualquier limitación de prueba en dispositivo real.                  |

## Verificación, documentación y Definition of Done

- **Comprobaciones previstas:** `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test:ci`, `npm run admin:test`, `npm run admin:build`, `npm run export:web`, `npm run test:web` (ampliado con comprobación de reflow a `320 px` y ampliación de texto al `200 %`), recorrido completo por teclado y revisión manual con TalkBack/VoiceOver cuando haya dispositivo disponible.
- **Documentación afectada:** [guía de tokens de diseño](../../development/ui-design-tokens.md), [catálogo de historias](../../requirements/user-stories/10-visual-consistency-and-ux.md), [Product Backlog](../../backlog/product-backlog.md), [matriz de trazabilidad](../../validation/traceability.md) y este plan.
- **Definition of Done aplicable:** [Definición de Terminado común](../../methodology/definition-of-done.md), `ADR-0007` y criterios WCAG 2.2 AA (`HU-095`).
- **Evidencia:**
  - **Ejecutado sobre `PR 14.1` (`feat/sprint-14-design-tokens`, commit `6b60a5a`):**
    - `npm run format:check` (`All matched files use Prettier code style!`).
    - `npm run lint` (sin errores).
    - `npm run typecheck` (correcto en los 4 workspaces: `@unimovil/admin`, `@unimovil/api`, `@unimovil/mobile`, `@unimovil/contracts`).
    - `npm run test:ci`: `38` suites / `196` pruebas pasando, incluyendo las nuevas pruebas de contraste AA, tipografía, primitivos UI y banners semánticos en `apps/mobile/src/shared/ui/ui-primitives.test.tsx` y `apps/mobile/src/shared/errors/states.test.tsx`.
    - `npm run export:web` (exportación web completada sin errores; `8` rutas estáticas).
  - **Cortes 14.2–14.4:** [verificación conjunta y pruebas manuales pendientes](verification.md).

## Incremento y cierre

Los cuatro cortes están integrados en `main`. La tarea T8 sigue abierta hasta completar las comprobaciones pendientes que recoge la [evidencia](verification.md). La validación del alcance y la aceptación del incremento corresponden al Product Owner.

### Sprint Review

Pendiente de celebración al finalizar el Sprint 14.

### Sprint Retrospective

Pendiente de celebración al finalizar el Sprint 14.
