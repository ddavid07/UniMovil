# Sprint 14 — pulido visual, tokens de diseño y accesibilidad AA

- **Estado:** Cerrado por aceptación del Product Owner el 18/12/2026, con una excepción limitada de verificación. T1–T7 completadas; T8 parcial porque siguen sin ejecutarse los recorridos con TalkBack y VoiceOver en dispositivos físicos. El incremento aceptado corresponde al código integrado hasta `dce6df8`; la excepción mantiene abiertos `HU-095.4` y la comprobación nativa de `HU-100.2`. La aceptación del incremento no registra una Sprint Review ni una retrospectiva como celebradas. Véanse la [decisión de cierre](#aceptación-del-product-owner-18122026) y la [evidencia por plataforma](verification.md#evidencia-del-incremento-integrado).

## Sprint Goal y valor

### Sprint Goal

Unificar el sistema visual de UniMovil hacia una interfaz cartográfica más limpia, legible y coherente con la identidad de la UCM, corrigiendo los contrastes y riesgos de reflow pendientes de WCAG 2.2 AA (`HU-095`) sin alterar el mapa base OSM (`ADR-0007`), los contratos ni la lógica de negocio.

## Sprint Backlog

### Historias del Sprint Backlog

| ID     | Historia                                                                                                               | Resultado esperado                                                                                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HU-095 | [Utilizar una interfaz accesible](../../requirements/user-stories/08-security-privacy-and-quality.md)                  | Corregir contrastes pendientes (marcadores web, inicial seleccionada en resultados, bordes de control `>= 3:1`), diferenciación no cromática, suelo `>= 12 px`, reflow a `320 px` y ampliación al `200 %`.                            |
| HU-010 | [Consultar el mapa del campus](../../requirements/user-stories/02-campus-map-search-and-places.md)                     | Refinamiento visual: perímetro del campus más ligero (`fillOpacity` `0,03–0,04`), paridad visual de rutas y marcadores Web/Nativo, ficha de lugar seleccionada con acceso rápido «Cómo llegar» y atribución OSM visible (`ADR-0007`). |
| HU-099 | [Consultar UniMovil desde un navegador web](../../requirements/user-stories/09-public-web-client.md)                   | Refinamiento visual: cabecera adaptable a `320 px`, buscador y chips limpios, lista de resultados sin truncado agresivo y coherencia móvil-escritorio.                                                                                |
| HU-100 | [Utilizar una interfaz visualmente coherente y clara](../../requirements/user-stories/10-visual-consistency-and-ux.md) | Historia aprobada y refinada por el PO (prioridad media, orden 54 del backlog); incremento aceptado el 18/12/2026 con excepción limitada (`HU-095.4` y comprobación nativa de mapa de `HU-100.2` abiertas).                           |

## Refinamiento y decisión del Product Owner — 16/12/2026

El Product Owner aprueba HU-100 para el Sprint 14, le asigna prioridad media y la sitúa en el orden 54 del Product Backlog, inmediatamente después de las historias de prioridad alta. El refinamiento conserva los cinco criterios de aceptación y confirma estos límites:

- Los tokens y primitivos cubren el cliente móvil, el web público y la administración; los criterios de accesibilidad de HU-095 siguen siendo independientes.
- El mapa mantiene el relleno del campus entre `0,03–0,04`, el contorno granate perceptible, símbolos diferenciables, la acción «Cómo llegar» y la atribución OSM; no cambia el proveedor ni habilita teselas offline.
- Los estados visuales distinguen carga, error, vacío, caducidad y desconexión, con reintento solo cuando sea seguro.
- Las pantallas secundarias se adaptan hasta `320 px` y `200 %` sin perder texto ni acciones; administración conserva controles de rol y navegación por teclado.

Los cortes 14.1–14.4 ya se encuentran integrados en `main`. Esta decisión completa T1 como clarificación y orden del backlog; no es una Sprint Review ni acepta criterios para los que aún falte evidencia. El equipo de desarrollo conserva la decisión sobre capacidad y descomposición técnica del Sprint Backlog.

## Alcance, decisiones y dependencias

### Base y alcance aprobados

- Base integrada: Sprint 13, con cierre aceptado por el PO en la PR #134.
- Alcance del PO: HU-100 aprobada y priorizada; criterios de HU-010 y HU-099 refinados y matriz `320 px`/`200 %` confirmada en T1.
- Entorno de CI y Chromium disponibles para ejecutar `test:ci` y `test:web`.

### Incluye

- Ampliación de `apps/mobile/src/shared/theme.ts` con tokens de color AA, tipografía (`>= 12 px`), espaciado, radios y 3 niveles de elevación manteniendo los alias existentes.
- Creación de 5 primitivos base ligeros en `apps/mobile/src/shared/ui/` (`SurfaceCard`, `ActionButton`, `FilterChip`, `CollapsibleSection`, `ScreenShell`), ajustes de foco en `apps/mobile/src/styles/web.css` y renovación visual de `StateBanner` en `apps/mobile/src/shared/errors/index.tsx`.
- Pulido visual del mapa (`CampusMap.tsx`, `LeafletCampusMap.web.tsx`, `leaflet.css`), pantalla principal (`CampusScreen.tsx`), buscador (`PlaceSearch.tsx`), filtros (`PlaceCategoryFilters.tsx`), resultados (`PlaceResults.tsx`) y atribución (`MapAttribution.tsx`).
- Homogeneización de paneles de herramientas (`RoutePlanner.tsx`, `TransitPanel.tsx`, `NearbyPlaces.tsx`, `MobilityResourcesPanel.tsx`) y de todas las pantallas y subvistas secundarias (`NoticesScreen.tsx`, `AccountScreen.tsx`, `PreferencesPanel.tsx`, `SavedRoutesHistoryPanel.tsx`, `NotificationInboxPanel.tsx`, `IncidentsScreen.tsx`, `IncidentFollowUp.tsx`, `HelpScreen.tsx`, `ResetPasswordScreen.tsx` y `AuthCallbackScreen.tsx`).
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

| ID  | Actividad y entregable                                                                                                                                                                                                              | Depende de       | Área funcional        | Estado                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | Validación del alcance con el PO (`HU-095`, `HU-100`, refinamientos de `HU-010`/`HU-099`) y definición de matriz de comprobación `320 px` y `200 %`.                                                                                | Cierre Sprint 13 | PO + equipo           | Refinamiento completado el 16/12/2026; aceptación final del incremento registrada el 18/12/2026 con la excepción de verificación documentada en este cierre. |
| T2  | Ampliar `theme.ts` con tokens AA, crear primitivos en `apps/mobile/src/shared/ui/`, ajustar `:focus-visible` en `web.css` y renovar `StateBanner`.                                                                                  | T1               | Sistema visual        | Integrada (#126 y #127)                                                                                                                                      |
| T3  | Suavizar perímetro del campus, unificar ruta peatonal y pines Web/Nativo, y diferenciar forma y símbolo de incidencias y avisos en mapa.                                                                                            | T2, ADR-0007     | Cartografía           | Integrada en #129                                                                                                                                            |
| T4  | Pulir cabecera a `320 px`, buscador, filtros, ficha de lugar con acceso «Cómo llegar», lista `PlaceResults` (contraste AA) y `MapAttribution`.                                                                                      | T2, T3           | Mapa y búsqueda       | Integrada en #129                                                                                                                                            |
| T5  | Aplicar primitivos y suelo tipográfico `>= 12 px` en `RoutePlanner`, `TransitPanel`, `NearbyPlaces` y `MobilityResourcesPanel`.                                                                                                     | T2               | Rutas y transporte    | Integrada en #130                                                                                                                                            |
| T6  | Unificar `NoticesScreen`, `AccountScreen`, `PreferencesPanel`, `SavedRoutesHistoryPanel`, `NotificationInboxPanel` («Sin leer»), `IncidentsScreen`, `IncidentFollowUp`, `HelpScreen`, `ResetPasswordScreen` y `AuthCallbackScreen`. | T2               | Pantallas secundarias | Integrada en #130, #136 y #140                                                                                                                               |
| T7  | Alinear variables CSS AA, bordes de control `>= 3:1` y navegación adaptable en `apps/admin/src/styles.css` y `App.tsx`.                                                                                                             | T1               | Administración        | Integrada en #131                                                                                                                                            |
| T8  | Ejecutar verificación transversal (`format:check`, `lint`, `typecheck`, `test:ci`, `admin:test`, `admin:build`, `export:web`, `test:web`, teclado/a11y).                                                                            | T4–T7            | Calidad               | Parcial, ver [evidencia](verification.md)                                                                                                                    |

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

### Resultado de la inspección técnica del 18/12/2026

El incremento revisado es [`dce6df8`](https://github.com/ddavid07/UniMovil/commit/dce6df8f02d700d43b74bb3cdf94a637bb6d2e81) de `main`. Tras los cuatro cortes, [#133](https://github.com/ddavid07/UniMovil/pull/133) corrigió el foco y el teclado, [#136](https://github.com/ddavid07/UniMovil/pull/136) mejoró los mensajes de la interfaz y [#140](https://github.com/ddavid07/UniMovil/pull/140) completó las pantallas secundarias y la auditoría tipográfica. La [verificación de T8](verification.md#evidencia-del-incremento-integrado) recoge los resultados por plataforma.

| Alcance                   | Resultado que se puede inspeccionar                                                                                     | Límite                                                                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| HU-010 y HU-100.2         | Mapa con relleno al 0,035, símbolos diferenciados, atribución OSM y acceso a «Cómo llegar» desde la ficha.              | Falta comprobar en dispositivo la legibilidad y el recorrido con lector; permanece abierta la comprobación nativa de HU-100.2. |
| HU-099 y HU-095.1–.3 y .5 | Búsqueda sin registro, lista textual, teclado, foco, contraste y adaptación a 320 px y al 200 % en los flujos probados. | El resultado web no acredita la experiencia con lectores móviles.                                                              |
| HU-100.1, .3 y .4         | Paleta, tipografía mínima de 12 px, estados y navegación común en las pantallas públicas y de cuenta.                   | La revisión de foco y anuncios mediante lector de pantalla en dispositivos queda en HU-095.4.                                  |
| HU-100.5                  | Navegación administrativa por teclado, indicador de sección y visibilidad según el rol.                                 | Las sesiones de la prueba de interfaz son simuladas.                                                                           |
| HU-095.4                  | Teclado web y ampliación comprobados.                                                                                   | Criterio abierto en móvil. T8 sigue parcial.                                                                                   |

### Aceptación del Product Owner (18/12/2026)

Tras inspeccionar el incremento de código integrado en `dce6df8`, el Product Owner acepta el cierre del Sprint 14 con una excepción de verificación acotada, de acuerdo con la [Definición de Terminado](../../methodology/definition-of-done.md#excepciones-de-verificación). Esta decisión acepta el incremento del Sprint; no declara satisfechos los criterios que siguen sin evidencia.

- **Criterios exceptuados.** `HU-095.4` queda abierto para el uso con TalkBack en Android y VoiceOver en iOS. En `HU-100.2` queda abierta únicamente la comprobación de legibilidad y paridad visual del mapa en dispositivos nativos. El resto de los criterios no se consideran verificados por esta excepción si la evidencia del incremento no los cubre.
- **Causa y evidencia.** No se dispuso de dispositivos físicos Android ni iOS para esos recorridos. La compilación Android y el arranque en simulador iOS pasaron en CI; no sustituyen una prueba interactiva con lectores de pantalla ni la inspección visual en dispositivos. La [verificación](verification.md#recorrido-nativo-pendiente) registra ambos resultados como «Sin ejecutar».
- **Riesgo aceptado para cerrar este Sprint.** Una persona usuaria de lector de pantalla podría no recibir el foco o los cambios de estado esperados; el mapa nativo podría diferir en legibilidad de lo inspeccionado en web. La excepción solo permite cerrar administrativamente el Sprint 14 y no declara conformidad WCAG completa ni autoriza distribución.
- **Seguimiento.** Mantener `HU-095.4` y la parte nativa de `HU-100.2` abiertas en el Product Backlog. Ejecutar el [recorrido nativo](verification.md#recorrido-nativo-pendiente) en dispositivos físicos, registrar configuración, resultados y defectos, y revisar de nuevo ambos criterios antes de declararlos satisfechos.
- **Alcance de la aceptación.** Se acepta el incremento de `dce6df8` con la excepción anterior. La inspección y decisión del Product Owner no se presentan como una Sprint Review con el equipo o stakeholders; no se ha añadido un acta de reunión.

### Sprint Review

No consta acta contemporánea de reunión con stakeholders para los Sprints 1–14. La inspección documentada del incremento `dce6df8` y la aceptación del Product Owner del 18/12/2026 (con la excepción acotada de `HU-095.4` y `HU-100.2`) quedan consolidadas en la tabla de [Sprint Reviews y Retrospectiva final](../../delivery/sprint-reviews-and-retrospectives.md).

### Sprint Retrospective

No constan actas contemporáneas de retrospectivas para los Sprints 1–13. La **retrospectiva honesta de cierre del Sprint 14 y balance del cuatrimestre** (trabajo concentrado en picos en lugar de ritmo diario, falta de comunicación interna, omisión de ceremonias/actas `M-02`, infrautilización de Issues/Projects y estimaciones, pruebas físicas tardías y plan concreto de cambios) está recogida en [Sprint Reviews y Retrospectiva final](../../delivery/sprint-reviews-and-retrospectives.md#22-retrospectiva-final-de-cierre-sprint-14-y-balance-del-cuatrimestre--18122026) como borrador honesto de cierre del 18/12/2026.

Las [actas](../../meetings/) contendrán únicamente reuniones celebradas. Se aplica el [tema 3.1](../../assets/course-materials/lecture-notes/topic-03-1-agile-and-scrum.pdf) sobre inspección y adaptación del backlog (pp. 34–36), mejora del equipo (pp. 37–39) e incremento y Definición de Terminado (pp. 48–51).
