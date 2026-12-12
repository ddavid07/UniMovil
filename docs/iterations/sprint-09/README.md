# Sprint 9 — avisos y restricciones del campus

- **Estado:** Cerrado y aceptado por el Product Owner el 30 de noviembre de 2026.

## Sprint Goal y valor

### Sprint Goal

El público puede consultar avisos vigentes sobre el campus y ver sus zonas afectadas; un gestor autorizado puede redactarlos, programarlos, publicarlos, modificarlos o retirarlos con una caducidad y trazabilidad claras.

## Sprint Backlog

### Historias del incremento

| ID     | Historia                                                                                                           | Resultado esperado                                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HU-016 | [Consultar cierres y restricciones en el mapa](../../requirements/user-stories/02-campus-map-search-and-places.md) | Motivo, periodo, actualización y ubicación cartográfica cuando existe un punto verificable; cualquier afección a rutas se comunica sin atribuir cruces no comprobados. |
| HU-057 | [Publicar un aviso](../../requirements/user-stories/05-incidents-and-notices.md)                                   | Borrador/publicación vinculados a zona o recurso, con autor y fecha.                                                                                                   |
| HU-058 | [Consultar avisos](../../requirements/user-stories/05-incidents-and-notices.md)                                    | Avisos activos filtrables, detalle de vigencia y enlaces a mapa/ruta.                                                                                                  |
| HU-059 | [Administrar un aviso](../../requirements/user-stories/05-incidents-and-notices.md)                                | Edición, programación y retirada con historial.                                                                                                                        |

## Alcance, decisiones y dependencias

### Entrada, alcance y límites

- Deben existir autorización administrativa, persistencia, auditoría y API integrada desde Sprints 6–8.
- Refinar tipos de aviso, fuente autorizada, prioridad, zonas, horario/uso horario, fecha de inicio, caducidad, publicación y retirada; definir quién confirma que una restricción física es cierta.
- Los incidentes reportados por usuarios no se convierten automáticamente en cierre ni en aviso oficial. Un dato sin revisión mantiene su naturaleza de aportación.
- Solo se cambian rutas frente a restricciones activas si la restricción está confirmada, geográficamente bien delimitada y el motor puede recalcularla con seguridad. Este incremento dispone de puntos y referencias de catálogo, no de polígonos verificados; muestra la ubicación puntual resoluble y un aviso informativo sin afirmar que la ruta cruce el área ni desviar el trazado.
- Las notificaciones push, la programación masiva, el correo y la publicación en canales institucionales quedan fuera de este Sprint. HU-063/064 se refinan en Sprint 12 como preferencias, buzón privado y presentación local/foreground; ADR-0023 descarta el envío push remoto y la entrega en segundo plano.

### Cliente público web

HU-016 y HU-058 deben mostrar avisos, vigencia y zonas afectadas también en el navegador, tanto en mapa como en lista accesible. Solo datos publicados por la API aparecen en el cliente público; redacción, programación y retirada permanecen en la aplicación administrativa.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                            |
| ------------- | ----------------------------------------------------------------------------------------- |
| Product Owner | Aclarar qué constituye aviso oficial y aceptar texto, prioridad, vigencia y visibilidad.  |
| Scrum Master  | Facilitar la adaptación ante falta de fuente o autoridad de publicación.                  |
| Developers    | Implementar ciclo de vida, permisos, vista de gestión y trazabilidad.                     |
| Developers    | Presentar en web y móvil avisos y restricciones sin inducir a confiar en datos caducados. |
| Developers    | Validar geometría/fechas, probar límites y conservar fuentes.                             |

## Plan inicial y seguimiento

### Plan de trabajo y dependencias

| ID  | Actividad y entregable                                                                                                                               | Depende de            | Área funcional        | Estado en rama actual                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | Refinar estados de aviso, prioridad, zona, calendario, fuentes, condiciones de publicación y retirada.                                               | HU-057–059; Sprint 8  | PO + Developers       | Decisiones de producto aceptadas; límites técnicos registrados en [ADR-0019](../../adr/0019-official-notices-lifecycle-and-routing-bounds.md)                                              |
| T2  | Definir contrato y modelo persistente de aviso y restricción; revisar zona geométrica, huso horario, autoría, vigencia e historial.                  | T1                    | API/datos             | Implementado (`packages/contracts/src/notices.ts`, tabla `unimovil.notices`, vista `public_notices`, migración `0005`)                                                                     |
| T3  | Confirmar rol, atribución y fuente de cada aviso; actualizar ADR de datos/cartografía si afecta decisiones vigentes.                                 | T1, ADR-0004/0008     | Producto + datos      | Implementado campo `source_name`/`source_reference` obligatorio y límites documentados en `ADR-0019` y `data-sources.md`                                                                   |
| T4  | Implementar endpoints de borrador, validación, publicación, actualización, retirada y consulta filtrada; autorizar todas las mutaciones en servidor. | T2, T3                | API/seguridad         | Implementado (`NoticesController`, `AdminNoticesController`, `NoticesService`, `RolesGuard`, concurrencia `expectedRevision` y auditoría)                                                  |
| T5  | Implementar vistas administrativas para redactar, previsualizar, programar, editar y retirar avisos.                                                 | T4                    | Admin                 | Implementado (`apps/admin`: `NoticesManagementView`, previsualización pública, cola filtrable, programación UTC/local y retirada con motivo)                                               |
| T6  | Implementar listado/detalle público y capa de mapa en móvil/web con vigencia, zona, fecha y texto accesible.                                         | T4                    | Clientes públicos     | Implementado: detalle con fecha `updatedAt`, acción solo para ubicaciones resolubles y marcador seleccionable en MapLibre y Leaflet; ubicación textual cuando no existe punto cartográfico |
| T7  | Integrar restricciones activas con cálculo solo en los casos verificados y cubiertos; explicar si no afectan el cálculo.                             | T2, servicio de rutas | Rutas/API             | Implementado como aviso informativo accesible; se explica que no se ha comprobado el cruce de la ruta y no se modifica automáticamente el grafo sin geometría verificada (`ADR-0019`)      |
| T8  | Probar caducidad, zona, fecha límite, rol, retirada, cambio de contenido, fuente, cliente web/móvil y no duplicación.                                | T4–T7                 | Calidad               | Implementado con pruebas de dominio/API/admin, interfaz, navegación a mapa, marcadores en clientes móvil/web y smoke web multi-viewport; resultados finales registrados en el cierre.      |
| T9  | Actualizar historias, riesgos, OpenAPI, guía de publicación y datos; validar CI, build web y builds nativos.                                         | T8                    | Calidad/documentación | Documentación funcional y trazabilidad sincronizadas; CI y comprobaciones finales registrados en este cierre.                                                                              |

### Archivos previstos

`apps/api/src/` (`notices/` y `incidents/incident-audit.service.ts`), `apps/admin/src/` (`NoticesManagementView.tsx`, `domain/notices-admin.ts`), `packages/contracts/src/notices.ts`, `apps/api/drizzle/0005_notices_and_audit_extension.sql`, `scripts/test-local-supabase.mjs`, `apps/mobile/src/features/campus/` y/o `features/notices/`, Product Backlog, `ADR-0019`, trazabilidad y documentación operativa.

## Riesgos y respuestas

| Riesgo                                                    | Probabilidad / impacto | Mitigación y respuesta                                                                                                                          | Seguimiento |
| --------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Aviso incorrecto o sin autoridad                          | Media / Alta           | Identificar fuente y responsable; impedir publicación hasta validar. Retirar si la fuente deja de sostenerlo.                                   | PO + datos  |
| Restricción caducada sigue cambiando rutas                | Media / Alta           | Evaluar vigencia en servidor y cliente; pruebas con borde temporal/huso horario; expirar por defecto.                                           | API + rutas |
| Geometría incompleta sugiere un área o desvío incorrectos | Media / Alta           | No representar un punto como perímetro; conservar la zona textual y no modificar rutas hasta disponer de geometría confirmada y cálculo seguro. | Datos + QA  |
| La vista pública expone borradores o notas internas       | Baja / Crítica         | Endpoints separados, autorización negativa y contratos mínimos; probar usuario anónimo.                                                         | Seguridad   |

## Verificación, documentación y Definition of Done

### Verificación y Definition of Done

Pruebas de dominio cubren estado/vigencia y conflicto de fechas; tests API comprueban roles, publicación, retirada y aislamiento de borradores; tests de integración comprueban mapa y ruta restringida; pruebas de interfaz cubren estado vacío, zona, actualización y texto accesible. No usar los datos anecdóticos de `initial-data.ts` como eventos reales.

La documentación describe cómo verificar una fuente, publicar/retirar y resolver caducidad. Para este cierre, el Product Owner acepta el incremento el 30 de noviembre de 2026 a partir de la evidencia automatizada y manual registrada aquí. Android se valida en emulador API 36; la validación nativa iOS queda como excepción específica de Sprint 9 por falta de macOS/Xcode y no se sustituye por exportación JavaScript.

## Incremento y cierre

- **Consulta pública de avisos y restricciones (HU-016, HU-058):** la pantalla pública /notices ofrece filtros, vigencia, zona, fuente y fecha real updatedAt. «Ver zona en el mapa» se ofrece solo cuando las coordenadas o el placeId resuelven a un punto; la navegación centra y selecciona el marcador en MapLibre y Leaflet. Si no se resuelve ubicación, se mantiene el detalle textual y se explica la limitación. El marcador representa un punto y no el perímetro de una zona.
- **Impacto y advertencia en cálculo de rutas peatonales (HU-016.4, ADR-0019, T7):** RoutePlanner muestra un aviso accesible para avisos vigentes con affectsRouting=true, con nota y fuente. Aclara que no se ha comprobado si la ruta atraviesa la zona y que el trazado no cambia automáticamente sin geometría verificada.
- **Ciclo de vida, administración y auditoría de avisos oficiales (`HU-057`, `HU-059`):** modelo de persistencia `unimovil.notices` (migración `0005`), vista de base de datos `unimovil.public_notices`, control de estados operativos (`draft`, `scheduled`, `active`, `expired`, `withdrawn`), endpoints protegidos por rol (`RolesGuard`: `manager` / `admin`), concurrencia optimista (`expectedRevision` con `409 Conflict`), eventos inmutables de auditoría en `unimovil.incident_audit_events` (`create_notice`, `update_notice`, `publish_notice`, `withdraw_notice`) y panel de gestión en `apps/admin` con previsualización pública.
- **Batería de pruebas y verificación técnica (TDD y regresión):**
  - `npm run test:ci`: 23 suites y 92 pruebas Jest pasando en `apps/mobile`, incluidos helper de resolución de ubicaciones, navegación de avisos y marcadores.
  - `npm run api:test`: 12 suites y 36 pruebas pasando con `tsx --test` en `apps/api`, incluidos indicadores auditables de cambios de aviso sin registrar valores de texto libre.
  - `npm run admin:test`: 4 suites y 11 pruebas pasando con `tsx --test` en `apps/admin`.
  - `npm run typecheck`: completado sin errores en los cuatro workspaces (`@unimovil/admin`, `@unimovil/api`, `@unimovil/mobile`, `@unimovil/contracts`).
  - `npm run lint`: completado sin errores ESLint en el repositorio.
  - `npm run admin:build`: compilación de producción completada con Vite 7.
- **Límites documentados y excepciones:**
  - La validación nativa iOS es la excepción específica de Sprint 9 por falta de macOS/Xcode; export:ios verifica únicamente el bundle JavaScript.
  - Los avisos y cuentas utilizados en desarrollo local continúan siendo sintéticos sobre Supabase local; la publicación de avisos reales requiere convenio y autorización operativa previa de las fuentes institucionales del campus UCM.

### Sprint Review

El incremento integrado en `main` (`PR #75`, `#77`, `#78`) fue inspeccionado y aceptado por el Product Owner el 30 de noviembre de 2026 con las evidencias de pruebas, exportación web/Android y excepciones documentadas en este registro. Posteriormente se celebró la sesión de Revisión Técnica Formal con el Grupo 6 el 30 de noviembre de 2026 ([acta RTF](../../meetings/2026-11-30-rtf-unimovil-grupo-6.md)).

### Sprint Retrospective

**Estado: sin registro.** No consta un acta de retrospectiva contemporánea en [`docs/meetings/`](../../meetings/) atribuible al cierre del Sprint 9. Como medida de mejora rastreable acordada en la Revisión Técnica Formal del 30 de noviembre de 2026 (`M-02`), la lista de comprobación de cierre sigue pendiente de aplicación y evaluación en la siguiente retrospectiva celebrada: actualizar `docs/validation/README.md`, revisar `RG-11`/`RG-13` en `docs/risks/risk-management-plan.md`, asociar cada recuento de pruebas a su fecha/SHA y registrar el resultado de retrospectiva en `docs/meetings/`. El responsable de seguimiento y el Sprint de evaluación deberán quedar indicados en esa acta real.
