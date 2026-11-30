# Acta de la reunión de Revisión Técnica Formal (RTF)

| Campo                         | Contenido                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Proyecto y grupo revisado** | **UniMovil** (Movilidad en el Campus de Moncloa, UCM) — Grupo 8                                                                                                                                                                                                                                                                                  |
| **Producto revisado**         | Cliente móvil y web (`apps/mobile`), panel de administración (`apps/admin`), API REST (`apps/api`), contratos/migraciones (`packages/contracts`, `0005`), datos GTFS EMT y documentación del incremento (`ADR-0019`, matriz de trazabilidad, historias de usuario y guía de demostración RTF), contrastados sobre el commit `244cab3` (PR `#75`) |
| **Fecha de la reunión**       | 30/11/2026 _(inspección inicial: 26/11/2026 · comprobación de horarios EMT: 29/11/2026)_                                                                                                                                                                                                                                                         |
| **Informe de partida**        | Informe RTF del Grupo 6 (Planificador de estudios): **2 defectos graves, 4 moderados y 1 leve** (dictamen previo propuesto: rechazo condicionado hasta verificar los hallazgos `01` y `02`)                                                                                                                                                      |
| **Reglas aplicadas**          | Se revisa el producto, no al productor. Los problemas se exponen y se contrastan con evidencia del código sin resolver la implementación durante la sesión; tras acordar el cierre de cada punto, las correcciones quedan registradas con su prueba de verificación.                                                                             |

---

## 1. Asistentes y roles

| Grupo                              | Nombre               | Rol en la reunión              |
| ---------------------------------- | -------------------- | ------------------------------ |
| Grupo 6 (Planificador de estudios) | Joaquín Palmer       | Jefe de revisión y registrador |
| Grupo 6 (Planificador de estudios) | Yong Sheng Zhou Zhou | Revisor                        |
| Grupo 8 (UniMovil)                 | Pedro Cespón         | Revisado                       |
| Grupo 8 (UniMovil)                 | David Candales       | Revisado                       |

---

## 2. Agenda (fijada antes de la reunión y respetada)

1. Exposición breve del producto y alcance del incremento por el equipo productor (Grupo 8 · UniMovil).
2. Exposición de las pegas identificadas por el grupo revisor (Grupo 6 · Planificador de estudios), por orden de severidad (**graves → moderados → leve**).
3. Posición del grupo revisado ante cada pega (**aceptada**, **aceptada con matiz** o **justificada**) y revisión de observaciones INVEST sobre `HU-016`, `HU-057` y `HU-058`.
4. Acuerdo sobre acciones de cierre, seguimiento, dictamen final y conformidad de asistentes.

---

## 3. Desarrollo de la reunión

### 3.1 Exposición del producto por el grupo revisado

El equipo de UniMovil resume la arquitectura del monorepo (`apps/mobile` con Expo/React Native Web/MapLibre/Leaflet, `apps/admin` con React/Vite separado, `apps/api` con NestJS/Drizzle sobre Supabase local y `packages/contracts` con esquemas Zod compartidos) y el progreso incremental hasta el Sprint 9. Se explica que en la versión `244cab3` (PR `#75`) estaba integrado el corte de servidor, migración `0005`, auditoría y gestión administrativa de avisos, y que posteriormente (`PR #78` y `PR #77`, commit `95ef75a`) se integraron la vista pública `/notices` y las advertencias de rutas en `RoutePlanner`. Sobre esa base se revisan en detalle los 7 puntos del informe de partida y su verificación en código.

---

## 4. Pegas del grupo revisor y posición del grupo revisado

Leyenda de severidad: **G** = grave (10 puntos) · **M** = moderado (3 puntos) · **L** = leve (1 punto).

Leyenda de posición: ✅ Aceptada · 🟡 Aceptada con matiz · 🔵 Justificada.

### 4.1 Defectos graves (G)

| ID     | Pega resumida                                                                                                                                                                                                                                                                                              | Posición | Respuesta del grupo revisado                                                                                                                                                                                 | Acción y verificación aplicada                                                                                                                                                                                                                                                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **01** | **El gestor puede actuar sobre un aviso distinto (`apps/admin`):** al seleccionar `A` y cambiar rápidamente a `B`, la lista marca `B` pero el formulario mantiene los datos de `A` y una respuesta tardía de `A` puede sobrescribir `B`, provocando que guardar, publicar o retirar envíen el `ID` de `A`. |    ✅    | Se acepta íntegramente. En `NoticesManagementView.tsx`, el efecto de carga de detalle no cancelaba peticiones anteriores ni bloqueaba las acciones cuando `selectedNotice.id` difería de `selectedNoticeId`. | **A-01 (cerrada):** añadido `createLatestNoticeLoader` (control por secuencia monótona + `AbortSignal`), limpieza inmediata de `selectedNotice` al cambiar selección y bloqueo de formulario/botones mediante `canMutateSelectedNotice`. Cubierto con prueba de respuestas desordenadas (`B` antes que `A`) en `apps/admin/test/notices-admin.spec.ts`.                              |
| **02** | **La baja puede borrar adjuntos de una cuenta activa (`AccountController.deleteAccount`):** `removeEvidenceForUser` borra o encola las evidencias de Storage antes de llamar a `auth.deleteUser`. Si falla el proveedor de identidad, la cuenta sigue activa sin sus adjuntos.                             |    ✅    | Se acepta íntegramente. El orden anterior destruía los objetos en Storage antes de confirmar la baja en Supabase Auth.                                                                                       | **A-02 (cerrada):** dividida la operación en `listEvidencePathsForUser` → `auth.deleteUser` → `cleanupEvidencePaths` (con cola de reintentos `storage_cleanup_queue` solo tras confirmar la baja). Cubierto con prueba negativa en `apps/api/test/account.controller.spec.ts` verificando que ante fallo de identidad los archivos no se eliminan y que al reintentar sí se limpian. |

### 4.2 Defectos moderados (M)

| ID     | Pega resumida                                                                                                                                                                                                                                                                                                                    | Posición | Respuesta del grupo revisado                                                                                                                                                                                                                                                                                                                                                                                      | Acción y verificación aplicada                                                                                                                                                                                                                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **03** | **El filtro de línea puede dejar la lista vacía (`TransitPanel.tsx` / `transit.ts`):** en Cristo Rey (`4514`) a las `07:06:16` del lunes 30, `upcomingDeparturesForStop` devolvía las 3 primeras salidas globales (`C2`, `132`, `82`) y el componente filtraba por la línea `44` (`07:10`) después del recorte.                  |    ✅    | Se acepta íntegramente. El límite (`limit = 3`) se aplicaba antes de filtrar por la línea seleccionada.                                                                                                                                                                                                                                                                                                           | **A-03 (cerrada):** añadido parámetro opcional `lineId` en `upcomingDeparturesForStop` para filtrar por línea antes de truncar a `limit`, conservando las 3 primeras globales en la vista sin línea seleccionada. Probado con el reloj exacto de Cristo Rey (`4514`, línea `44` a las `07:10`) en `transit.test.ts` y `TransitPanel.test.tsx`. |
| **04** | **A medianoche cambia la lista de forma brusca (`upcomingDeparturesForStop`):** en `4514`, a las `23:59:59` del `30/11` devolvía vacío y a las `00:00:01` del `01/12` devolvía tres `C2` (`05:35`, `05:45`, `05:55`), porque examinaba solo `[0, -1]` y omitía el día siguiente (`+1`) que `calculateTransitRoute` sí contempla. |    ✅    | Se acepta íntegramente. Existía asimetría entre `calculateTransitRoute` (`[-1, 0, 1]`) y `upcomingDeparturesForStop` (`[0, -1]`).                                                                                                                                                                                                                                                                                 | **A-04 (cerrada):** actualizado `serviceDateOffsets` a `[-1, 0, 1]` en `upcomingDeparturesForStop` manteniendo la ventana de `0..86.400 s`. Verificado con prueba de borde temporal `23:59:59` vs `00:00:01` en `transit.test.ts`.                                                                                                             |
| **05** | **Cambiar el título puede adelantar la caducidad (`notices-admin.ts`):** los inputs `datetime-local` editan hasta el minuto, de modo que una caducidad con segundos (p. ej. `10:30:45`) pasaba a `10:30:00` al guardar un cambio exclusivo del título.                                                                           |    ✅    | Se acepta íntegramente. Reconstruir siempre el instante desde la cadena `YYYY-MM-DDTHH:mm` truncaba los segundos cuando las fechas no se modificaban.                                                                                                                                                                                                                                                             | **A-05 (cerrada):** conservados `originalStartsAt` / `originalExpiresAt` y sus cadenas locales base en `NoticeFormDraft` con `resolveNoticeInstantIso` al editar y publicar. Verificado cambiando solo el título sobre `10:30:45.000Z` en `notices-admin.spec.ts`.                                                                             |
| **06** | **La consulta pública tiene criterios pendientes (`ADR-0019` / `traceability.md`):** en la versión revisada (`244cab3`), `ADR-0019` ya describía el consumo web/móvil cuando `HU-058` público y `HU-016` mapa/rutas aún figuraban pendientes en la matriz.                                                                       |    🟡    | **Aceptada con matiz:** en `244cab3` faltaba distinguir explícitamente en `ADR-0019` que solo estaba integrado el corte servidor/admin. Posteriormente (`PR #78` y `PR #77`, `95ef75a`), se integraron `/notices` y la alerta en `RoutePlanner`, pero seguía pendiente precisar en `ADR-0019` qué parte entró en cada fase y el alcance exacto de `HU-016.4` (aviso acotado frente a desvío automático de grafo). | **A-06 (cerrada):** actualizado `ADR-0019` detallando la integración por fases (`#75` vs `#77`/`#78`) y el comportamiento vigente en `HU-016.4` (`02-campus-map-search-and-places.md` y `05-incidents-and-notices.md` completados con criterios de ordenación, pantallas destino y alcance de tramo vs zona).                                  |

### 4.3 Defecto menor (L)

| ID     | Pega resumida                                                                                                                                                                                                                                                                           | Posición | Respuesta del grupo revisado                                                                           | Acción y verificación aplicada                                                                                                                                                                                                                                                      |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------: | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **07** | **La guía de demostración mezcla dos incrementos (`docs/validation/testing-and-rtf-demo.md`):** la cabecera y el Modo B indicaban `Sprints 1–8` mientras la tabla de verificaciones incluía pruebas del Sprint 9 sin paso reproducible específico ni separación de requisitos Supabase. |    ✅    | Se acepta íntegramente. La guía no se actualizó de forma homogénea al añadir las pruebas del Sprint 9. | **A-07 (cerrada):** actualizado el alcance de cabecera a **Sprints 1–9**, separados explícitamente **Modo A** (sin Supabase) y **Modo B** (Supabase local), actualizados los contadores reales por suite y añadido el **Paso 6** específico de Sprint 9 (`HU-016`, `HU-057`–`059`). |

### 4.4 Revisión de observaciones INVEST (`HU-016`, `HU-057`, `HU-058`)

- **Independiente y pequeña (`HU-016`):** se acuerda mantener diferenciada la visualización informativa con vigencia (`NoticesScreen` y banner en `RoutePlanner`) respecto al bloqueo automático de aristas del grafo peatonal, sujeto a disponer de geometría verificada de tramo (`ADR-0019`).
- **Negociable y valiosa (`HU-057.4`, `HU-058`):** explicitado en [05-incidents-and-notices.md](../requirements/user-stories/05-incidents-and-notices.md) que los avisos vigentes se consultan en `/notices`, que los que afectan a rutas muestran alerta en `RoutePlanner`, que a igual prioridad ordena `updatedAt` descendente y que los avisos con `placeId` o coordenadas habilitan «Ver en el mapa».
- **Estimable y comprobable (`HU-016.4`):** definidos en [02-campus-map-search-and-places.md](../requirements/user-stories/02-campus-map-search-and-places.md) ambos casos de aceptación (tramo identificado con `affectsRouting` + `routeImpactNote` frente a zona aproximada meramente informativa).

---

## 5. Lista de acciones acordadas

| Acción                                                           | Responsable               | Estado  | Evidencia de cierre                                                                                |
| ---------------------------------------------------------------- | ------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| **A-01** (selección asíncrona segura en `apps/admin`)            | Equipo UniMovil (Grupo 8) | Cerrada | `NoticesManagementView.tsx`, `notices-admin.ts`, `notices-admin.spec.ts`                           |
| **A-02** (baja segura de cuenta antes de limpiar Storage)        | Equipo UniMovil (Grupo 8) | Cerrada | `account.controller.ts`, `incidents.service.ts`, `account.controller.spec.ts`                      |
| **A-03** (filtro por línea antes de truncar en paradas)          | Equipo UniMovil (Grupo 8) | Cerrada | `transit.ts`, `TransitPanel.tsx`, `transit.test.ts`, `TransitPanel.test.tsx`                       |
| **A-04** (inclusión del día `+1` en cruce de medianoche)         | Equipo UniMovil (Grupo 8) | Cerrada | `transit.ts`, `transit.test.ts`                                                                    |
| **A-05** (preservación de segundos en edición parcial de avisos) | Equipo UniMovil (Grupo 8) | Cerrada | `notices-admin.ts`, `NoticesManagementView.tsx`, `notices-admin.spec.ts`                           |
| **A-06** (alcance por fases en `ADR-0019` y refinamiento INVEST) | Equipo UniMovil (Grupo 8) | Cerrada | `ADR-0019`, `02-campus-map-search-and-places.md`, `05-incidents-and-notices.md`, `traceability.md` |
| **A-07** (coherencia Sprints 1–9 y pasos Modo A/B en guía RTF)   | Equipo UniMovil (Grupo 8) | Cerrada | `docs/validation/testing-and-rtf-demo.md`                                                          |

---

## 6. Informe sumario

| Campo                                  | Contenido                                                                                                                                                                                                                           |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Proyecto, grupo revisado y versión** | UniMovil — Grupo 8 (`Pedro Cespón` y `David Candales`) — Versión base `244cab3`, contraste sobre `main` (`95ef75a`) y cierre en rama `fix/rtf-grupo-6-findings`                                                                     |
| **Qué se revisó**                      | Cliente móvil/web, panel administrativo, API REST, contratos/migraciones, horarios GTFS EMT, historias de usuario, `ADR-0019`, matriz de trazabilidad y guía RTF                                                                    |
| **Fecha**                              | 30/11/2026                                                                                                                                                                                                                          |
| **Qué se descubrió**                   | **7 problemas**: 2 graves (`01`, `02`), 4 moderados (`03`–`06`) y 1 leve (`07`). Índice de fase provisional del informe de partida: `(2 × 10 + 4 × 3 + 1) / 7 = 4,71` (`0,28` por cada mil líneas sobre `16,75` KLOC de referencia) |
| **Posición del grupo revisado**        | 6 aceptadas íntegramente (`01`, `02`, `03`, `04`, `05`, `07`) y 1 aceptada con matiz (`06` por integración posterior en `#77`/`#78`); 0 rechazadas                                                                                  |
| **Verificación tras correcciones**     | `npm run test:ci` (**22 suites / 87 pruebas**), `npm run api:test` (**12 suites / 35 pruebas**), `npm run admin:test` (**4 suites / 11 pruebas**), `npm run admin:build`, `npm run lint` y `npm run typecheck`                      |
| **Conclusiones y decisión**            | **Se acepta con cambios** (correcciones implementadas y cubiertas con pruebas de regresión en `fix/rtf-grupo-6-findings`)                                                                                                           |
| **Seguimiento**                        | Comprobación final por el Grupo 6 sobre los commits y pruebas de la rama de cierre antes/después de la integración en `main`                                                                                                        |

---

## 7. Decisión final

Los 7 hallazgos son reproducibles, acotados y corregibles sin rediseñar el producto. Tras acordar las 7 acciones y comprobar su corrección y cobertura de pruebas:

- [x] **Se acepta con cambios:** se corrigen los 7 puntos acordados con sus pruebas de regresión y el equipo revisor verifica el cierre.
- [ ] Se acepta sin cambios.
- [ ] Se rechaza (requiere nueva RTF completa tras rehacer el incremento).

---

## 8. Registro de revisión (firmas)

| Asistente            | Grupo                              | Rol                            | Conformidad con la decisión |
| -------------------- | ---------------------------------- | ------------------------------ | --------------------------- |
| Joaquín Palmer       | Grupo 6 (Planificador de estudios) | Jefe de revisión y registrador | Acepta                      |
| Yong Sheng Zhou Zhou | Grupo 6 (Planificador de estudios) | Revisor                        | Acepta                      |
| Pedro Cespón         | Grupo 8 (UniMovil)                 | Revisado                       | Acepta                      |
| David Candales       | Grupo 8 (UniMovil)                 | Revisado                       | Acepta                      |

**¿Se acepta la revisión?** Sí, con los cambios acordados y las pruebas de regresión incorporadas.

_Acta redactada para el registro oficial de la RTF entre el Grupo 6 (revisor) y el Grupo 8 (revisado). Fecha: 30/11/2026._
