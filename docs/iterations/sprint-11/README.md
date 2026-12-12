# Sprint 11 — transporte, importación y salud de fuentes

- **Estado:** Cerrado el 12/12/2026 con aceptación del Product Owner. El incremento completo (`T1`–`T9`) está integrado en `main` mediante las PR [#97](https://github.com/ddavid07/UniMovil/pull/97)–[#100](https://github.com/ddavid07/UniMovil/pull/100): API e importación GTFS (`ADR-0021`), panel administrativo, consumo público móvil/web, pruebas y documentación. La CI de PR #100 ejecutó correctamente `test:local-supabase` con Docker, las pruebas unitarias, exportaciones de plataforma y el smoke web. No se hicieron pruebas de ejecución nativa Android/iOS; la excepción y el riesgo residual están aceptados por el Product Owner y descritos al final. No consta registro de una retrospectiva de este Sprint.

## Sprint Goal y valor

### Sprint Goal

El gestor puede mantener registros manuales de transporte y actualizar el snapshot estático GTFS de EMT mediante una importación validada y supervisada, con procedencia y vigencia claras y sin perder el snapshot válido ante errores.

## Sprint Backlog

### Historias candidatas

| ID     | Historia                                                                                          | Resultado esperado                                                                    |
| ------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| HU-072 | [Gestionar transporte y paradas](../../requirements/user-stories/07-administration-and-data.md)   | Líneas, paradas, recorridos y calendario con estados de calidad y desactivación.      |
| HU-074 | [Importar datos externos](../../requirements/user-stories/07-administration-and-data.md)          | Vista previa/validación, errores corregibles y aplicación segura sin borrado parcial. |
| HU-075 | [Consultar el estado de los datos](../../requirements/user-stories/07-administration-and-data.md) | Última actualización, procedencia, caducidad y filtros de obsolescencia.              |
| HU-080 | [Gestionar fuentes con errores](../../requirements/user-stories/07-administration-and-data.md)    | Errores visibles, contenido afectado marcado y reintento controlado.                  |

## Alcance, decisiones y dependencias

### Entrada, alcance y límites

- Sprint 4 define los modelos de transporte y la fuente/conjunto estático que se use; Sprint 10 deja el patrón de administración y salud de datos conectado.
- La fuente inicial acotada es el ZIP estático GTFS oficial de EMT Madrid aprobado en [ADR-0013](../../adr/0013-emt-gtfs-and-transit-routing.md). La ficha y el recurso del proveedor declaran licencia Open Data Commons Attribution License; metadatos comprobados el 02/12/2026. La atribución y las fechas del snapshot se conservan.
- El primer corte admite un snapshot completo, cargado manualmente por un administrador. No incluye URL/fuentes arbitrarias, GeoJSON, OSM, importación incremental, descarga programada, scraping, incidencias operativas ni ETA.
- Para reconciliar el snapshot se usan los identificadores GTFS de origen; las reglas de validación de IDs, relaciones y archivos requeridos deben seguir la [especificación oficial GTFS Schedule](https://gtfs.org/documentation/schedule/reference/) vigente y sus [buenas prácticas de publicación](https://gtfs.org/documentation/schedule/schedule-best-practices/), y concretarse en diseño técnico. Reimportar el mismo archivo no duplica datos.
- La vista previa muestra el origen y fechas/versión disponibles, hash, número de altas/cambios/desactivaciones y advertencias/errores. La publicación requiere confirmación explícita y cero errores bloqueantes. Todo error bloqueante conserva íntegro el snapshot activo.
- Una nueva versión válida sustituye el snapshot completo de origen: las entidades ausentes se desactivan lógicamente y conservan historial. Los registros manuales quedan fuera de la reconciliación GTFS. El primer corte no permite sobreescribir manualmente campos propiedad de EMT.
- El gestor puede desactivar administrativamente una línea/parada de cualquiera de los dos orígenes, con motivo y reactivación explícita. Esta decisión local no modifica los campos fuente y persiste tras importaciones posteriores; un elemento que el snapshot vigente omita sigue inactivo aunque tenga una desactivación local previa.
- La fecha del proveedor, la importación, la comprobación y el intervalo de servicio son datos distintos. Si la fuente no permite determinar el periodo de servicio, se muestra como no declarado/desconocido y no se afirma que el conjunto esté actualizado. Un periodo vencido lo marca desactualizado sin borrar el último snapshot válido.
- Los fallos no activan reintentos o publicaciones automáticas. Un administrador puede cargar una versión corregida e iniciar otro intento de forma explícita.
- No incorporar HU-028 en tiempo real ni programar scraping no autorizado.

### Refinamiento funcional del Product Owner (02/12/2026)

| Historia | Alcance y reglas de producto refinadas                                                                                                                                                                                                                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HU-072   | Separar registros y campos manuales de los gestionados por GTFS. El gestor edita los manuales; los datos fuente GTFS se corrigen al importar. Permitir una desactivación administrativa local con motivo que persiste entre imports hasta la reactivación explícita; no cambiar con ella los atributos GTFS.                                                |
| HU-074   | Un único origen/formato inicial: el ZIP estático GTFS oficial de EMT. Importación completa, manual y con confirmación tras vista previa. Se muestran hash, fechas/metadatos disponibles y altas/cambios/bajas; se rechaza el snapshot entero ante errores bloqueantes. Misma fuente/hash es idempotente y no borra desactivaciones administrativas locales. |
| HU-075   | Mostrar por separado fecha de actualización declarada por EMT, importación, comprobación e intervalo de servicio declarado por GTFS. Si no se puede evaluar la vigencia, comunicar “no declarada/desconocida”; no usar la fecha de descarga como prueba de actualidad.                                                                                      |
| HU-080   | Registrar errores de descarga/archivo/formato/validación con contexto útil para el administrador. No publicar parcial ni modificar el snapshot activo al fallar; marcar el estado para revisión y permitir un reintento manual tras corregir o sustituir el archivo. No exponer trazas al público.                                                          |

Estos acuerdos fijan el resultado de producto y el límite inicial. Developers deben confirmar durante Sprint Planning la capacidad, descomponer el trabajo y definir parser, versionado de GTFS, staging, atomicidad, persistencia/auditoría, la relación técnica entre desactivación local y snapshot fuente, política de advertencias y detalles del reporte. Este refinamiento no representa una reunión del equipo ni significa que Sprint 11 haya sido seleccionado o iniciado.

### Cliente público web

Los datos de líneas, paradas, calendarios y su procedencia/vigencia se reflejan en el cliente público web junto con la aplicación móvil. La administración de importaciones continúa en `apps/admin`; errores, caducidad y ausencia de datos deben comunicarse con el mismo significado en ambas superficies públicas.

### Decisiones y dependencias

La autorización de uso de la fuente está respaldada por la ficha vigente de EMT y la licencia publicada; conservar la atribución y revalidar estos metadatos cuando se descargue un nuevo snapshot. Developers deben resolver el diseño de importación y reconciliación, el significado de errores bloqueantes/advertencias, almacenamiento y retención del archivo, registro de auditoría, transacciones, límites de carga y operación/reintentos. Revisar ADR-0003, ADR-0013 y la política de auditoría. No configurar secretos de proveedor reales en CI ni en el repositorio.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Product Owner | Refinar HU-072/074/075/080, alcance de la fuente, estados de vigencia y resultado esperado ante errores. |
| Scrum Master  | Hacer visibles dependencias de operadores/fuentes externas.                                              |
| Developers    | Diseñar y mantener validación, staging, transacciones y reconciliación.                                  |
| Developers    | Dar control explicable al operador sin ocultar errores o el alcance de importación.                      |
| Developers    | Mostrar fecha/estado de forma coherente en web/móvil y desactivar datos vencidos según política.         |
| Developers    | Probar archivos hostiles, permisos, errores y regresiones en las tres superficies.                       |

## Plan inicial y seguimiento

### Responsabilidades y tareas

| ID  | Actividad y entregable                                                                                                                               | Dependencias               | Área funcional        | Estado del trabajo de producto / siguiente paso                                                                                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Refinar formatos, claves de origen, actualización completa, diferencias manual/GTFS, conflictos, caducidad y ejemplos de aceptación.                 | HU-072/074/075/080; S4/S10 | PO + Developers       | Refinamiento PO completado (02/12); Developers confirman alcance y descomposición en Sprint Planning.                                                                                                                                                                                                                                                                                   |
| T2  | Verificar ficha/licencia EMT y documentar procedencia, atribución, acceso al ZIP y metadatos del snapshot.                                           | T1                         | Producto + datos      | Ficha y licencia verificadas el 02/12; documentados el uso manual de ZIP, atribución ODC-By y fechas separadas en `docs/development/data-sources.md` y `ADR-0021`.                                                                                                                                                                                                                      |
| T3  | Diseñar proceso de importación reproducible, staging, vista previa, informe de errores, confirmación, rollback y auditoría.                          | T2                         | Arquitectura/datos    | Diseñado en [ADR-0021](../../adr/0021-transit-management-and-gtfs-import.md) y migración `0007_transit_management_and_gtfs_imports.sql` (`transit_import_runs`, `transit_active_snapshot`).                                                                                                                                                                                             |
| T4  | Implementar parser y validadores estrictos para líneas, paradas, secuencia, calendarios, coordenadas y estados.                                      | T3                         | API/contratos         | Implementado en `packages/contracts/src/transit-admin.ts`, `apps/api/src/transit/gtfs-zip.ts` y `gtfs-validator.ts` (pruebas en `transit-gtfs.spec.ts`).                                                                                                                                                                                                                                |
| T5  | Implementar aplicación atómica/idempotente de importación y conservar elementos previos ante fallo parcial.                                          | T4                         | API/datos             | Implementado en `apps/api/src/transit/transit-import.service.ts` y `transit-management.service.ts` (bloqueo consultivo, SHA-256 idempotente y preservación de desactivaciones locales).                                                                                                                                                                                                 |
| T6  | Conectar panel de importación, vista previa, resultado, errores y reintento seguro; no permitir que un error se convierta en una acción destructiva. | T5                         | Admin                 | Integrado en `main` (`#98`): `apps/admin/src/components/GtfsImportPanel.tsx`, `TransitEntitiesPanel.tsx`, `TransitManagementView.tsx`, `domain/transit-admin.ts` y `api/admin-client.ts` (`22` pruebas en `admin:test`).                                                                                                                                                                |
| T7  | Implementar panel de salud/caducidad y señal pública coherente en línea, parada, mapa y ruta de móvil/web.                                           | T5, reglas de vencimiento  | API/admin/clientes    | Implementado: salud administrativa en `GtfsImportPanel.tsx` (`#98`) y consumo público móvil/web (`GET /api/transit/dataset` con respaldo `Modo A`) en `repository.ts`, `transit.ts`, `TransitPanel.tsx`, `RoutePlanner.tsx` y `CampusScreen.tsx`, con las 4 fechas, origen manual/GTFS (`Provisional`/`Confirmado`), avisos `outdated`/`unknown` y exclusión de entidades desactivadas. |
| T8  | Probar archivos corruptos, import repetido, registros desconocidos, conflicto manual, rollback, caída de fuente y renovación autorizada.             | T4–T7                      | Calidad               | Completada e integrada en PR #100: `api:test` (63 pruebas), `admin:test` (22), `test:ci` (120), pruebas de controlador/RBAC y ZIP hostil, `test:local-supabase` con flujo Sprint 11, y smoke web Chromium en `1280 × 800` y `390 × 844`; los checks requeridos de CI pasaron el 03/12/2026.                                                                                             |
| T9  | Actualizar política, fuentes, runbook, ADR, OpenAPI, backlog; ejecutar CI, build web y builds nativos.                                               | T8                         | Documentación/calidad | Documentación sincronizada en PR #100 y en el cierre actual; CI, Supabase local y smoke web en verde. La validación en ejecución nativa se exceptúa por decisión PO y queda como riesgo aceptado. Aceptación funcional del Product Owner registrada el 12/12/2026.                                                                                                                      |

### Archivos previstos

`apps/api/src/` (importación/fuentes), `apps/admin/src/` (operación), `apps/mobile/src/features/transit/`, el cliente web público definido en el Sprint 3, `packages/contracts/`, scripts de validación y pruebas. Actualizar `docs/development/data-sources.md`, runbook/guía, ADR, historias 07, backlog, contratos y reglas de retención.

## Riesgos y respuestas

| Riesgo                                                                            | Probabilidad / impacto | Mitigación y respuesta                                                                                                                                                                                                       | Seguimiento      |
| --------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Cambian o dejan de estar disponibles la ficha, licencia o recurso estático de EMT | Media / Alta           | Revalidar la ficha y licencia antes de cada nuevo snapshot; detener actualización si desaparece la autorización o cambia el recurso.                                                                                         | Producto + datos |
| Import parcial sobreescribe datos válidos                                         | Media / Crítica        | Staging, transacción, idempotencia, simulación y rollback; mantener la publicación bloqueada si falla una validación.                                                                                                        | API/datos        |
| Errores quedan ocultos o no recuperables                                          | Media / Alta           | Informe con campo/registro/causa, estado desactualizado y acción segura; prueba de reintento.                                                                                                                                | Admin + calidad  |
| Fecha incorrecta hace parecer vigente un horario viejo                            | Media / Alta           | Validar fechas y política de expiración por fuente; exponer última actualización.                                                                                                                                            | Datos            |
| La exportación de JavaScript no descubre defectos propios del runtime nativo      | Media / Alta           | Mantener pruebas automatizadas, exportaciones y smoke web; no afirmar validación nativa y programar la comprobación antes de publicar en una plataforma nativa. El Product Owner acepta el riesgo residual para este cierre. | Calidad + PO     |

## Verificación, documentación y Definition of Done

### Verificación y Definition of Done

Pruebas de contrato y parser comprueban formatos, rangos, secuencia y errores; pruebas de integración demuestran atomicidad, reconciliación e idempotencia; pruebas admin confirman autorización, persistencia de desactivaciones locales y presentación de fallos; las pruebas móvil comprueban contenido desactualizado y mensaje de usuario. Incluir ZIP corrupto, snapshot válido, import repetido, elemento omitido, periodo vencido/no declarado y desactivación local previa a una nueva importación. Ejecutar sin secretos y con copias sintéticas del formato autorizado.

DoD: ningún fallo parcial destruye registros válidos; procedencia, vigencia y reversión son comprobables; CI/documentación están al día; build web y builds nativos iOS/Android verificables; criterios comprobados en clientes públicos y aceptación de producto. No se presenta como automática una fuente actualizada manualmente.

## Incremento y cierre

Las historias HU-072, HU-074 y HU-080, y la extensión de HU-075 para salud GTFS, quedaron integradas mediante las PR #97–#100. La PR #100 pasó CI y ejecutó la integración con Supabase local en Docker. Los resultados incluyen controles de acceso, rechazo de ZIP/CSV hostiles, preservación del snapshot ante error, importación atómica e idempotente, persistencia de bajas administrativas, pruebas de clientes y smoke web en dos tamaños. La exportación de JavaScript no se considera prueba de ejecución nativa.

### Excepción de verificación nativa Android e iOS

- **Criterio afectado:** comprobación de la aplicación en ejecución nativa Android e iOS, indicada en el DoD del Sprint.
- **Causa:** por decisión del Product Owner no se ejecutan pruebas nativas Android ni se abre un emulador; no hay un entorno macOS/Xcode disponible para iOS.
- **Evidencia disponible:** CI pasó pruebas unitarias y de API/admin, integración de Supabase local, exportaciones Android/iOS/web y smoke web Chromium. Estas comprobaciones no prueban instalación, permisos ni ejecución en un dispositivo nativo.
- **Riesgo residual:** pueden existir defectos específicos del runtime, permisos o integración nativa que las pruebas automatizadas y exportaciones no detecten.
- **Aceptación:** el Product Owner acepta cerrar funcionalmente el Sprint con esta limitación registrada el 12/12/2026. La aceptación no equivale a declarar Android o iOS nativamente validados.
- **Trabajo pendiente:** validar la ejecución nativa antes de afirmar compatibilidad nativa completa o publicar una aplicación móvil; no bloquea la aceptación funcional de este incremento.

### Sprint Review — aceptación del Product Owner

El 12/12/2026, el Product Owner, Daniel David (`ddavid07`), revisó las historias, la implementación integrada en `main` y la evidencia de CI, y aceptó HU-072, HU-074, HU-075 y HU-080 para el alcance refinado del Sprint. La aceptación incluye la excepción nativa descrita arriba. Este registro documenta una decisión PO; no atribuye la aceptación a una reunión celebrada.

### Sprint Retrospective

**Estado: sin registro.** No se incorpora un acta retroactiva ni se afirma que se celebrara una retrospectiva. Sigue pendiente evaluar en la próxima retrospectiva real la mejora de cierre documental acordada en M-02 de la RTF: asociar los recuentos de pruebas con fecha y SHA, comprobar el índice y revisar riesgos y trazabilidad.
