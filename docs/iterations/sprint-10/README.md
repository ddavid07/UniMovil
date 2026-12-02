# Sprint 10 — administración del catálogo y sus permisos

- **Estado:** Cerrado el 02/12/2026 con aceptación del Product Owner y excepción registrada para la validación nativa Android. El refinamiento PO ([PR #85](https://github.com/ddavid07/UniMovil/pull/85)), backend ([PR #86](https://github.com/ddavid07/UniMovil/pull/86)), panel ([PR #87](https://github.com/ddavid07/UniMovil/pull/87)), consumo público ([PR #89](https://github.com/ddavid07/UniMovil/pull/89)) y cierre de calidad/documentación ([PR #92](https://github.com/ddavid07/UniMovil/pull/92)) están integrados en `main`. CI de PR #92 pasó análisis TypeScript, calidad, exportaciones de plataformas, migración/pruebas de Supabase local y smoke web; CI de PR #94 también pasó esos checks. No se realizó validación nativa Android; la exportación JavaScript de CI no la sustituye. La validación nativa iOS sigue siendo la excepción registrada en Sprints anteriores.

## Sprint Goal y valor

### Sprint Goal

Un gestor autorizado puede mantener lugares, categorías y datos de accesibilidad desde el panel, y las personas usuarias reciben los cambios publicados con procedencia y estado conocidos.

## Sprint Backlog

### Historias previstas para Sprint 10

| ID     | Historia                                                                                          | Resultado esperado                                                                               |
| ------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| HU-070 | [Gestionar edificios y lugares](../../requirements/user-stories/07-administration-and-data.md)    | Crear, editar y desactivar lugares con validación y efecto público tras publicar.                |
| HU-071 | [Gestionar puntos y categorías](../../requirements/user-stories/07-administration-and-data.md)    | Mantener categorías e iconos sin dejar puntos huérfanos.                                         |
| HU-073 | [Gestionar accesibilidad](../../requirements/user-stories/07-administration-and-data.md)          | Mantener accesos/obstáculos, estado, revisión y autoría sin convertir desconocido en confirmado. |
| HU-075 | [Consultar el estado de los datos](../../requirements/user-stories/07-administration-and-data.md) | Ver procedencia, actualización, vencimiento y errores por conjunto/registro.                     |
| HU-076 | [Gestionar usuarios y roles](../../requirements/user-stories/07-administration-and-data.md)       | Administración de cuentas/roles con controles contra pérdida del último administrador.           |

HU-077 y HU-097, trabajadas en el Sprint 8, son capacidades de soporte para los cambios de este Sprint.

## Alcance, decisiones y dependencias

### Entrada y alcance

- Requiere autenticación y autorización server-side, auditoría y API de Sprints 6–8.
- El panel no usa `initial-data.ts` como base operativa. El dato creado/modificado se valida y persiste en la API antes de aparecer en consultas públicas.
- El catálogo de lugares y categorías tiene un ciclo explícito de borrador, publicación y desactivación lógica; los cambios de borradores no modifican la proyección pública vigente.
- Los registros públicos conservan procedencia y fecha de comprobación. Solo se usan fuentes documentadas y cuyo uso esté permitido; el rol de gestión registra una revisión de UniMovil, no una aprobación institucional de la UCM.
- Los datos de accesibilidad usan los estados de certeza de ADR-0017. Un dato sin evidencia o comprobación vigente permanece desconocido y no respalda una afirmación de ruta accesible.
- La administración de categorías no deja lugares publicados huérfanos; las categorías y lugares asociados se reasignan o desactivan antes de retirar una categoría.
- La matriz funcional `manager`/`admin`, la protección del último administrador y la gestión server-side de roles están refinadas en HU-076. El perfil público no concede permisos.
- La política inicial de revisión es 365 días para datos de lugares y 90 para datos de accesibilidad; las fuentes pueden imponer una vigencia menor. La taxonomía no caduca automáticamente y se revisa al publicar una versión del catálogo.
- No incluye importar automáticamente archivos externos; ese ciclo se trata en Sprint 11.

### Cliente público web

Los lugares, categorías y datos de accesibilidad publicados deben aparecer en el cliente web público además de móvil, con fecha/procedencia y estados de borrador, desactivado o pendiente de revisión respetados. Las tareas de creación, publicación, permisos y gestión siguen en `apps/admin`; el navegador público nunca recibe borradores ni operaciones de administración.

### Refinamiento funcional del Product Owner (2026-11-30)

| Historia | Decisión de producto registrada                                                                                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HU-070   | La publicación es explícita; editar un registro publicado prepara una nueva revisión sin alterar lo visible. Desactivar exige motivo, conserva historial/favoritos y lo excluye de búsquedas y rutas nuevas. |
| HU-071   | Los nombres visibles son únicos sin distinguir mayúsculas/minúsculas ni espacios exteriores. No se borran categorías referenciadas; primero se reasignan o desactivan sus lugares activos.                   |
| HU-073   | Se aplican exactamente los estados de ADR-0017. La revisión de un gestor no se presenta como certificación de la UCM; sin evidencia suficiente el estado queda `unknown`.                                    |
| HU-075   | Revisión cada 365 días para lugares y cada 90 días para accesibilidad; una vigencia de fuente más corta prevalece. Categorías no caducan por tiempo y se revisan al publicar el catálogo.                    |
| HU-076   | `manager` gestiona/publica catálogo; `admin` añade gestión de cuentas, roles y funciones reservadas. Solo `admin` asigna roles; nunca puede quedar inactivo el último administrador.                         |

Este refinamiento completa el trabajo funcional del Product Owner. No sustituye la confirmación de capacidad de Developers ni cierra decisiones técnicas de esquema, migración, contratos, concurrencia o retención.

### Decisiones previas necesarias

El modelo de persistencia/migraciones, contratos, proyección pública, concurrencia, catálogo de fuentes por campo y eventos de auditoría siguen a cargo del diseño técnico y deben resolverse antes de implementar los elementos afectados. Aplican ADR-0015 (identidad y sesiones), ADR-0017 (certeza y procedencia de accesibilidad) y ADR-0019 (patrón de autorización y vigencia de avisos, sin extender automáticamente su modelo de datos al catálogo). Si una decisión técnica nueva afecta la arquitectura, Developers deben proponer un ADR antes de integrarla. La política institucional de conservación y una instancia/cuenta de servicio de producción siguen sin estar configuradas; el desarrollo y la verificación continúan limitados a datos sintéticos locales.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Product Owner | Refinar campos, publicación, roles, procedencia y vigencia; trabajo funcional registrado en las historias HU-070/071/073/075/076. |
| Scrum Master  | Exponer dependencias de permisos, fuentes y cuentas de servicio; facilitar adaptación.                                            |
| Developers    | Implementar esquema, validación, permisos, auditoría y consultas consistentes.                                                    |
| Developers    | Construir flujos de gestión y estados de error/carga/vacío.                                                                       |
| Developers    | Consumir registros publicados en web y móvil sin exponer borradores ni atributos desconocidos.                                    |
| Developers    | Probar controles, mantener trazabilidad y actualizar las guías de mantenimiento.                                                  |

## Plan inicial y seguimiento

### Responsabilidades funcionales y plan de trabajo

| ID  | Actividad y entregable                                                                                                                                                                                   | Depende de                 | Área funcional        | Estado en rama actual                                                                                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Product Owner: definir campos y reglas de borrador/publicación/desactivación y matriz funcional de roles (refinado); Developers: concretar validación y diseño técnico antes de implementar.             | Historias + Sprints 6–8    | PO + Developers       | Completado (`docs/requirements/user-stories/07-administration-and-data.md` y [ADR-0020](../../adr/0020-catalog-accessibility-health-and-account-governance.md))                                                                       |
| T2  | Diseñar esquema de categorías, lugares, accesos y estados; definir cómo se relacionan con la auditoría existente.                                                                                        | T1                         | API/datos             | Integrado en `main` (`#86`: contratos en `packages/contracts/src/catalog.ts`, `account-governance.ts` y migración `0006`)                                                                                                             |
| T3  | Implementar endpoints de consulta pública y mutación administrativa con validación, autorización y paginación.                                                                                           | T2                         | API/seguridad         | Integrado en `main` (`#86`: `CatalogPublicController`, `AdminCatalogController`, `AccountsGovernanceController`, `RolesGuard`)                                                                                                        |
| T4  | Implementar panel conectado a la API para filtrar, crear, editar, previsualizar, publicar y desactivar registros.                                                                                        | T3                         | Admin                 | Integrado en `main` (`#87`: `CatalogManagementView`, `AccessibilityManagementView`, `AccountGovernanceView`)                                                                                                                          |
| T5  | Integrar cambios publicados en catálogo, fichas y mapa de los clientes móvil y web; distinguir borrador, publicado, desactivado y desactualizado sin exponer borradores.                                 | T3, T4                     | Clientes públicos     | Integrado en `main` (`#89`: `catalogRepository`, pantallas de campus/cuenta/incidencias/avisos, `MobilityResourcesPanel`, `RoutePlanner` y `test-web.mjs`)                                                                            |
| T6  | Implementar vista de salud con fuente, actualización, comprobación, estado y errores; aplicar los umbrales PO de 365 días (lugares) y 90 días (accesibilidad) respetando vigencias más cortas de origen. | T2, política PO de validez | API/admin             | Integrado en `main` (`#86`–`#87`: `CatalogDataHealthService` y `DataHealthView`)                                                                                                                                                      |
| T7  | Probar permisos, integridad referencial, doble edición, último administrador, publicación y auditoría.                                                                                                   | T3–T6                      | Calidad               | Completado en local y CI: API `48/48`, admin `17/17`, Jest `108/108` (`25` suites), `test:web` y `test:local-supabase` en CI de PR #92.                                                                                  |
| T8  | Revisar accesibilidad del panel y cliente web, build web, builds Android/iOS, documentación de operadores y CI; actualizar fuentes y ADR en la misma PR.                                                 | T7                         | Calidad/documentación | Completado en local y CI: exports web/Android/iOS y checks de calidad/web en PR #92; la exportación no constituye validación nativa. No se hizo validación nativa Android; iOS conserva su excepción previa.             |
| T9  | Inspeccionar el Incremento, adaptar backlog y registrar el estado de cada criterio con evidencia.                                                                                                        | T8                         | Scrum Team            | Completado el 02/12/2026: aceptación del Product Owner registrada abajo, backlog, matriz de trazabilidad e índice de iteraciones actualizados. La verificación nativa Android queda como excepción explícita.             |

### Archivos previstos

`apps/api/src/` y migraciones para catálogo/permisos; `packages/contracts/` para contratos; `apps/admin/src/` para gestión; `apps/mobile/src/features/campus/` y el cliente web público definido en el Sprint 3 para lectura. Pruebas API, admin y clientes públicos junto al módulo. Actualizar HU-070/071/073/075/076, backlog, ADR de datos/roles, OpenAPI, `data-sources.md` y guía admin.

## Riesgos y respuestas

| Riesgo                                              | Probabilidad / impacto | Mitigación y respuesta                                                                                 | Seguimiento       |
| --------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| Usuario con rol incorrecto puede publicar contenido | Baja / Crítica         | Autorización por endpoint, denegación por defecto y pruebas negativas. Detener publicación ante fallo. | Seguridad         |
| Cambios de esquema rompen el catálogo móvil         | Media / Alta           | Migraciones versionadas, validación de contratos y compatibilidad hacia atrás comprobada.              | API + móvil       |
| Se publica como accesible un dato no confirmado     | Media / Alta           | Estado de revisión y validación requeridos; conservar desconocido; retirar dato incorrecto.            | PO + datos        |
| Se pierde acceso administrativo                     | Baja / Alta            | Regla transaccional contra retirar último admin y prueba de recuperación operativa.                    | Seguridad + admin |

## Verificación, documentación y Definition of Done

### Verificación y Definition of Done

Los tests comprobarán acceso público de solo lectura, cada rol, validaciones de formulario y API, restricciones de desactivación, consistencia con el catálogo, fecha de validez y registro de cambios. Se comprobará que una edición no se anuncia públicamente hasta publicarse.

El DoD requiere datos operativos persistidos, contratos/migraciones reproducibles, trazabilidad, CI, documentación sincronizada, accesibilidad del panel y cliente web, build web y builds nativos iOS/Android. Los valores desconocidos se muestran como tales; ninguna prueba usa datos personales reales.

### Dependencias de permisos, fuentes y cuentas de servicio (Scrum Master)

- **Permisos y gobierno (`HU-076`, [ADR-0015](../../adr/0015-supabase-auth-and-sessions.md), [ADR-0020](../../adr/0020-catalog-accessibility-health-and-account-governance.md)):** `manager` gestiona y publica catálogo y accesibilidad; `admin` añade gestión de cuentas, roles y auditoría; el rol de ejecución `unimovil_runtime` tiene `DELETE` revocado. En local, la asignación sigue sujeta a `unimovil.account_roles` hasta disponer de una autoridad institucional.
- **Fuentes y vigencia (`HU-073`, `HU-075`, [ADR-0017](../../adr/0017-accessibility-data-confidence.md)):** las etiquetas comunitarias de OpenStreetMap (`community_osm`) no permiten publicar un recurso de accesibilidad como `confirmed`; sin fuente UCM autorizada ni evidencia referenciada, el recurso permanece `unknown`.
- **Cuentas de servicio y entorno gestionado ([Plan RSGR · RG-06](../../risks/risk-management-plan.md#rg-06--operaci%C3%B3n-de-cuentas-e-incidencias-con-datos-reales)):** no existe proyecto Supabase alojado, cuenta de servicio de producción ni SMTP gestionado. La adaptación acordada opera con Supabase local, datos sintéticos (`scripts/seed-local-incidents.mjs`), degradación automática a `unknown` al vencer la vigencia y respaldo sin conexión (`Modo A`) en cliente móvil/web.

### Avance registrado del incremento

- **Decisiones, API y panel administrativo integrados en `main` (`#86`, `#87`):** [ADR-0020](../../adr/0020-catalog-accessibility-health-and-account-governance.md), contratos en [catalog.ts](../../../packages/contracts/src/catalog.ts) y [account-governance.ts](../../../packages/contracts/src/account-governance.ts), migración Drizzle [0006_catalog_accessibility_health_and_roles.sql](../../../apps/api/drizzle/0006_catalog_accessibility_health_and_roles.sql), vistas públicas (`public_catalog_categories`, `public_catalog_places`, `public_accessibility_resources`), servicios en `apps/api/src/catalog/` y `apps/api/src/accounts/`, y vistas de administración en `apps/admin/src/components/` (con etiquetas accesibles `scope="col"`, `aria-expanded` y traducción en español de `effectiveCertaintyStatus` completadas en `T8`).
- **Consumo público móvil y web integrado en `main` (`#89`, `T5`) y ampliación de pruebas (`T7`):**
  - **Catálogo, categorías dinámicas y desactivación (`HU-070.5`, `HU-071.4`, `HU-071.5`):** [catalogRepository](../../../apps/mobile/src/features/campus/data/repository.ts) consulta `GET /catalog/places`, `GET /catalog/categories` (ordenadas por `displayOrder` y proyectadas con [placeCategoryName](../../../apps/mobile/src/features/campus/domain/places.ts) e `iconText`) y `GET /catalog/accessibility`. El bloqueo de desactivación en uso y los permisos de publicación se aplican exclusivamente en el servidor (`CatalogCategoriesService` y `RolesGuard`). Los lugares desactivados dejan de servirse en `GET /catalog/places` y desaparecen de [CampusMap.tsx](../../../apps/mobile/src/features/campus/map/CampusMap.tsx), [LeafletCampusMap.web.tsx](../../../apps/mobile/src/features/campus/map/LeafletCampusMap.web.tsx), [PlaceSearch.tsx](../../../apps/mobile/src/features/campus/components/PlaceSearch.tsx), [PlaceResults.tsx](../../../apps/mobile/src/features/campus/components/PlaceResults.tsx) y [RoutePlanner.tsx](../../../apps/mobile/src/features/campus/components/RoutePlanner.tsx); en [AccountScreen.tsx](../../../apps/mobile/src/features/account/AccountScreen.tsx), la lista textual de favoritos guardados conserva la fila como `Lugar no disponible / desactivado (<resourceId>)` sin ofrecer acción de destino (ni los favoritos activos ni los desactivados enlazan a ruta o mapa desde esa pantalla). El orden visible y filtrado con múltiples categorías publicadas queda cubierto en [CampusScreen.test.tsx](../../../apps/mobile/src/features/campus/CampusScreen.test.tsx) y [test-web.mjs](../../../scripts/test-web.mjs).
  - **Respuesta vacía frente a fallo de API (`Modo A`):** si `GET /catalog/places` o `GET /catalog/categories` devuelve HTTP OK con `items: []`, el cliente conserva el catálogo vacío sin sustituirlo por datos locales. Si la petición falla o agota el tiempo límite de 5 s, en `Modo A` recurre a [campus-places.json](../../../apps/mobile/src/features/campus/data/campus-places.json) y `defaultCategories`, y `catalogRepository.accessibility()` devuelve `[]` manteniendo la accesibilidad como desconocida (`unknown`); una copia sin conexión no puede conocer una desactivación remota posterior.
  - **Certeza de accesibilidad, vencimiento y rutas (`HU-073.4`, `HU-073.5`, `HU-075.3`, `HU-075.5`):** en `PublicAccessibilityResource`, el servidor transporta la certeza efectiva en el campo `certaintyStatus` (acompañado de `isVerifiedAccessible`, `authorityNotice`, `sourceName`, `checkedAt`, `reviewDueAt`, `isOutdated` y `restrictionSummary`). [MobilityResourcesPanel.tsx](../../../apps/mobile/src/features/campus/components/MobilityResourcesPanel.tsx) muestra certeza, fuente, fecha, aviso de restricción si está `affected`, advertencia `Información antigua · revisión pendiente.` cuando `isOutdated: true` y la nota explícita de revisión interna no certificada por la UCM (cubierto en [MobilityResourcesPanel.test.tsx](../../../apps/mobile/src/features/campus/components/MobilityResourcesPanel.test.tsx)). Si vence un lugar (`isOutdated: true`), sigue visible y [CampusScreen.tsx](../../../apps/mobile/src/features/campus/CampusScreen.tsx) muestra `Información antigua · revisión pendiente.` al seleccionarlo; si vence un atributo de accesibilidad, el servidor lo degrada y [effectiveCertaintyStatus](../../../apps/mobile/src/features/campus/domain/mobility.ts) vuelve a forzar `'unknown'` en cliente. Además, [assessAccessibleRoute](../../../apps/mobile/src/features/campus/domain/mobility.ts) y [RoutePlanner.tsx](../../../apps/mobile/src/features/campus/components/RoutePlanner.tsx) evalúan origen/destino y exigen evidencia `confirmed` en cada `wayId` del trazado: como el catálogo público no identifica `wayIds` (`evidence = []`), un extremo confirmado no acredita los tramos intermedios ni habilita falsas rutas accesibles (`HU-024` continúa abierta).
- **Evidencia local verificada el `30/11/2026` (base `main` `9c2d4d0`, rama `test/sprint-10-qa-traceability-and-docs`, Node `26.13.1`):**
  - `npm run lint` y `npm run typecheck` (4 workspaces): `0` errores.
  - `npm run api:test`: **14 suites / 48 pruebas** pasando (`0` fallos).
  - `npm run admin:test` y `npm run admin:build`: **5 suites / 17 pruebas** pasando y compilación Vite 7 limpia (`146` módulos).
  - `npm run test:ci`: **25 suites / 108 pruebas** Jest pasando en `apps/mobile` (`0` fallos, `0` snapshots).
  - `npm run check:expo`, `npm run export:android` (**1.905 módulos** en bundle Hermes), `npm run export:ios` (**1.910 módulos** en bundle Hermes) y `npm run export:web` (**8 rutas estáticas**, `1.550` módulos cliente / `1.608` SSR).
  - `npm run test:web`: smoke test con Chromium en `1280 × 800` y `390 × 844` para `/`, `/incidents` y `/notices`, verificando orden DOM de tres categorías publicadas, avisos de revisión pendiente en lugar y accesibilidad, restricciones activas, rutas y transporte.

## Incremento y cierre

El incremento implementado para HU-070, HU-071, HU-073, HU-075 y HU-076 quedó integrado en `main` mediante los PR #86, #87 y #89. Las pruebas automatizadas locales y los checks de CI de PR #92 pasaron, incluida la migración y prueba de integración contra Supabase local en Docker. Los checks equivalentes de calidad, bundles de plataforma y smoke web de PR #94 también pasaron; PR #94 fue una mejora adicional de mapa y transporte posterior al cierre del alcance funcional de este Sprint.

### Excepción de verificación nativa Android

- **Criterio afectado:** validación en ejecución nativa Android del incremento móvil, prevista en T8 y en la Definition of Done.
- **Causa:** el Product Owner decidió cerrar el Sprint sin ejecutar la validación nativa ni abrir un emulador.
- **Evidencia disponible:** CI pasó `export:android`, `export:ios`, pruebas automatizadas y smoke web; la exportación Hermes verifica el bundle JavaScript, no la compilación/instalación/ejecución nativa Android.
- **Riesgo:** no se descartan defectos específicos del runtime, permisos o integración nativa Android.
- **Aceptación:** el Product Owner acepta cerrar el incremento con esta limitación registrada (02/12/2026).
- **Trabajo pendiente:** realizar la validación nativa Android antes de afirmar que esa plataforma quedó validada; no bloquea la aceptación funcional registrada aquí.

### Sprint Review — aceptación del Product Owner

El 02/12/2026, el Product Owner, Daniel David (`ddavid07`), inspeccionó el incremento publicado en `main` y aceptó el resultado de Sprint 10: HU-070, HU-071, HU-073, HU-075 y HU-076. La aceptación incorpora la excepción de verificación nativa Android descrita arriba. Este registro documenta la decisión del Product Owner y no atribuye la aceptación a una reunión de equipo.
