# Sprint 8 — gestión de incidencias y auditoría

- **Estado:** Cerrado y aceptado por el Product Owner el 30 de noviembre de 2026. El incremento se integró en `main` mediante PRs `#65`, `#66`, `#70`, `#71`, `#72`, `#73` y `#74`; este documento conserva la evidencia y las limitaciones verificadas del Sprint.

## Sprint Goal y valor

### Sprint Goal

Un gestor autorizado puede revisar una incidencia, cambiarla por una transición válida y dejar un registro consultable de quién actuó y cuándo, sin exponer información privada.

## Sprint Backlog

### Historias del incremento

| ID     | Historia                                                                                                          | Resultado esperado                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| HU-054 | [Gestionar una incidencia](../../requirements/user-stories/05-incidents-and-notices.md)                           | Cola filtrable, clasificación diferenciada de la prioridad percibida y moderación explícita de publicación. |
| HU-055 | [Actualizar el estado de una incidencia](../../requirements/user-stories/05-incidents-and-notices.md)             | Estados definidos, transiciones permitidas, respuesta privada al informante e historial.                    |
| HU-056 | [Confirmar que sigue activa](../../requirements/user-stories/05-incidents-and-notices.md)                         | Una respuesta vigente por cuenta e incidencia, caducidad a 30 días y consulta agregada.                     |
| HU-077 | [Consultar auditoría administrativa](../../requirements/user-stories/07-administration-and-data.md)               | Consulta administrativa de eventos de incidencias, de solo lectura y sin contenido sensible.                |
| HU-097 | [Mantener trazabilidad de cambios relevantes](../../requirements/user-stories/08-security-privacy-and-quality.md) | Primer corte de trazabilidad limitado a acciones de gestión de incidencias.                                 |

## Alcance, decisiones y dependencias

### Alcance y condiciones de entrada

- El Sprint 7 debe entregar datos de incidencias persistidos y una API autenticada, con publicación pública separada de información privada.
- El refinamiento funcional de estados, transiciones, roles de producto, datos visibles y confirmaciones está registrado en las historias HU-054–056, HU-077 y HU-097. La matriz técnica de autorización y su aplicación en servidor siguen siendo trabajo de Developers.
- No se inventa un SLA ni se atribuye autoridad institucional. En esta propuesta, los roles y datos de prueba son sintéticos y locales; el alta de gestores reales, el uso de incidencias reales y la publicación real requieren autorización operativa.
- La política de conservación y borrado excepcional de auditoría sigue pendiente de aprobación competente. La propuesta se limita a Supabase local con datos sintéticos y no habilita un servicio remoto ni una política de retención para producción.
- Los estados y la publicación son independientes. Una incidencia nueva permanece privada y ninguna transición de estado la publica automáticamente.
- La vista administrativa es privada y utiliza la API; no usa `initial-data.ts` como sistema operativo ni autoriza por ocultar botones en el cliente.
- No se implementa una eliminación ordinaria de registros de auditoría; su retención y borrado excepcional requieren política aprobada.

### Refinamiento funcional del Product Owner

El incremento de Sprint 8 cubre HU-054, HU-055, HU-056 y HU-077, y el primer corte de HU-097 limitado al dominio de incidencias. El resto de HU-097 permanece abierto para otros dominios. La especificación de producto y los resultados técnicos se mantienen separados: el Sprint Backlog identifica el incremento entregado y las filas de trabajo registran su implementación y evidencia.

| Actor              | Puede                                                                                                                                                  | Límites                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Público            | Consultar únicamente la proyección de incidencias publicadas.                                                                                          | No consulta reportes privados, evidencias, informantes ni datos de gestión.                               |
| Usuario registrado | Consultar sus propios reportes; confirmar una incidencia publicada que pueda ver o su propio reporte privado.                                          | No clasifica, asigna, cambia estados ni publica.                                                          |
| Gestor             | Consultar la cola y el detalle, corregir clasificación, asignar responsables, tramitar estados, moderar publicación y consultar evidencias necesarias. | No consulta la auditoría administrativa ni asigna roles.                                                  |
| Administrador      | Tramitar incidencias, consultar las evidencias necesarias y consultar auditoría administrativa.                                                        | La cuenta debe recibir el rol desde una operación autorizada del servidor; el perfil no concede permisos. |

La asignación operativa se realiza a una cuenta con rol de gestor. Los roles se conceden en servidor; para desarrollo se usarán identidades sintéticas.

- La cola muestra por defecto los casos recibidos, en revisión y en proceso; permite filtrar por estado, categoría y asignación, y ordena los activos por fecha de actualización ascendente. Esto no establece un plazo de atención.
- El estado inicial sigue siendo recibido y privado. Publicar o retirar requiere una acción explícita, una revisión y una proyección pública segura. Identificador público opaco, categoría, zona aproximada, resumen aprobado, estado público y fecha de actualización son los únicos datos de la proyección; no se exponen autoría, correo, adjuntos, respuestas privadas ni ubicación precisa.
- La prioridad percibida se conserva separada de la prioridad de gestión. Un caso en proceso debe tener responsable. Los duplicados se vinculan a una incidencia principal; los cierres por duplicidad o invalidez requieren motivo.
- Las transiciones permitidas, sus significados y las condiciones de cierre o reapertura están en HU-055. Cerrada es terminal; resuelta puede reabrirse por decisión de gestión. No hay transiciones automáticas ni SLA.
- Las confirmaciones de HU-056 caducan a los 30 días y gestión ve agregados vigentes, no la identidad de quien responde. No alteran estado, prioridad ni publicación.
- El historial privado del informante es el único canal de actualización incluido en esta propuesta; no se incluyen correo ni notificaciones push.
- La auditoría de HU-077 y HU-097 cubre en este corte las acciones de gestión de incidencias y accesos a evidencias. No representa cobertura de auditoría de otros dominios ni establece una duración de conservación.

### Cliente público web

La aplicación administrativa seguirá separada y será la única interfaz para la cola de gestión y auditoría. La web pública de este Sprint solo presenta al informante los estados y mensajes que puede consultar, bajo la autorización del servidor, en paridad con móvil; no expone notas internas ni acciones administrativas.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------- |
| Product Owner | Mantener ordenadas las historias, precisar los resultados funcionales y validar la información visible al informante. |
| Scrum Master  | Facilitar inspección/adaptación y visibilizar bloqueos de definición de roles y conservación.                         |
| Developers    | Integrar cola de trabajo y consultas de auditoría sin lógica de permisos únicamente cliente.                          |
| Developers    | Enforzar roles y transiciones, crear eventos de auditoría y proteger evidencias.                                      |
| Developers    | Presentar en web/móvil el estado público/propio y errores sin datos internos.                                         |
| Developers    | Cubrir permisos, trazabilidad, contratos y evidencia de las plataformas.                                              |

## Plan inicial y seguimiento

### Plan de trabajo

| ID  | Actividad y entregable                                                                                                                       | Depende de           | Área funcional         | Estado en rama actual                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Revisar el refinamiento funcional con Developers durante Sprint Planning y acordar el alcance seleccionable según capacidad y dependencias.  | Historias + Sprint 7 | PO + Developers        | Refinamiento de producto aplicado al alcance HU-054, HU-055, HU-056, HU-077 y corte de HU-097                                                                                                                                                                                                                           |
| T2  | Traducir los permisos de producto a una matriz técnica aplicada en servidor; proponer un ADR solo si surge una decisión técnica no cubierta. | T1, ADR de identidad | Seguridad/arquitectura | Implementado (`account_roles`, `RolesGuard`, `AuthService.resolveRole`)                                                                                                                                                                                                                                                 |
| T3  | Diseñar contratos, eventos de auditoría, consulta paginada y esquema; excluir contraseñas, tokens, fotos privadas y datos innecesarios.      | T2                   | API/datos              | Implementado (`packages/contracts`, migración `0004`, `IncidentAuditService`)                                                                                                                                                                                                                                           |
| T4  | Implementar endpoints de gestión con autorización en servidor y control optimista/transaccional de estado.                                   | T3                   | API                    | Implementado (`IncidentManagementController` / `Service`, concurrencia `revision`, evidencia auditada)                                                                                                                                                                                                                  |
| T5  | Conectar la vista de administración al API; agregar cola, búsqueda, filtros, detalle, motivo y estados vacíos/error.                         | T4                   | Admin                  | Implementado (`apps/admin` React/Vite/TS)                                                                                                                                                                                                                                                                               |
| T6  | Mostrar en móvil y web los cambios de estado que puede ver el informante, sin revelar notas internas ni identidad personal de otros actores. | T4                   | Clientes/API           | Integrado en `main` (`#70`, `#71`, `#73`): detalle propio, historial sin notas internas ni `actorId`, respuesta al informante y confirmaciones públicas y propias.                                                                                                                                                      |
| T7  | Registrar eventos auditables y construir vista de consulta con filtros y paginación, solo para rol autorizado.                               | T3, T4               | API + admin            | Integrado en `main` (`#66`): `GET /admin/audit-events` y `AuditLogView`                                                                                                                                                                                                                                                 |
| T8  | Probar transiciones inválidas, concurrencia, acceso por rol, logs/auditoría y no divulgación de adjuntos.                                    | T4–T7                | Calidad/seguridad      | Medición intermedia en CI de [PR #73](https://github.com/ddavid07/UniMovil/pull/73) (`e05c327`, 28/11/2026): API `26/26` (10 suites), admin `5/5` (2 suites), Jest `69/69` (20 suites), `lint`, `typecheck`, `admin:build`, `test:web` y `test:local-supabase`; consolidación de cierre en tabla inferior (`#76`/`#77`) |
| T9  | Actualizar historias, backlog, OpenAPI, guía de roles, retención y documentación; probar cliente web, builds Android/iOS y CI.               | T8                   | Calidad/documentación  | Completado: documentación de cierre sincronizada, CI en verde, exportaciones Android (1.897 módulos en bundle Hermes) y web verificadas, y limitaciones nativas documentadas.                                                                                                                                           |

### Archivos previstos para la implementación del Sprint

`apps/admin/src/` para vistas y cliente API; `apps/api/src/` para módulos, políticas y auditoría; `packages/contracts/` para estados y esquemas; `apps/mobile/src/features/incidents/` y el cliente web público definido en el Sprint 3 para el historial propio. Actualizar historias 05/07/08, Product Backlog, ADR aplicables, OpenAPI, pruebas y documentación operativa.

## Riesgos y respuestas

### Riesgos y respuesta

| Riesgo                                                  | Probabilidad / impacto | Mitigación y respuesta                                                                                           | Seguimiento     |
| ------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------- |
| Un rol débil habilita modificación administrativa       | Baja / Crítica         | Autorización central en cada endpoint; pruebas negativas por acción y denegación por defecto.                    | Seguridad       |
| Transiciones no acordadas causan estados inconsistentes | Media / Alta           | Modelo de estados explícito y pruebas de transición; mantener cambio pendiente si falta definición de autoridad. | PO + API        |
| Auditoría contiene datos personales o credenciales      | Media / Crítica        | Lista de campos permitidos, redacción, controles y pruebas de secretos; no capturar payloads completos.          | Seguridad       |
| Vistas admin continúan usando mocks                     | Media / Alta           | Pruebas de contrato y modo de error cuando API no responde; no presentar seed como registro real.                | Admin + calidad |

## Verificación, documentación y Definition of Done

### Verificación y Definition of Done

Probar cada estado/acción válida e inválida, aislamiento entre gestores y público, concurrencia, auditoría inmutable desde la app y la ausencia de secretos. Verificar que la vista de usuario diferencia estado público y nota interna. Validar roles y flujos en API, panel, móvil y tests de contrato.

DoD aplicado al incremento: criterios acordados satisfechos; migraciones reproducibles; CI y pruebas de seguridad verdes; administración y clientes públicos accesibles; flujos del informante comprobados en web y Android; documentación del flujo, roles y conservación alineada; exportación web y empaquetado Android verificados. El Product Owner acepta el incremento el 30 de noviembre de 2026. La validación nativa iOS queda como excepción específica de este Sprint por falta de macOS/Xcode; la exportación JavaScript no se presenta como validación nativa. Una vista que opere solo sobre datos en memoria no cumple el objetivo.

### Estado de cierre e incremento integrado

- **PRs integradas en `main`:** `#65` (refinamiento de backlog e incidencias), `#66` (migración `0004`, contratos compartidos, API de gestión/roles/auditoría y `apps/admin`), `#70` (detalle propio, historial, respuesta visible y confirmaciones en móvil/web), `#71` (exclusión de notas internas en consulta propia), `#72` (smoke test Chromium ampliado a `/incidents`, filtros y búsqueda por zona), `#73` (prueba e2e en Supabase local de privacidad en `/me/incidents/:id`) y `#74` / `#76` (sincronización y cierre documental).
- **Verificación automatizada inicial en integración (corte [PR #73](https://github.com/ddavid07/UniMovil/pull/73), commit `e05c327`, 28 de noviembre de 2026, sincronizado en [PR #74](https://github.com/ddavid07/UniMovil/pull/74) `6b9f30c`):** `npm run api:test` (`26/26` en 10 suites), `npm run admin:test` (`5/5` en 2 suites), `npm run test:ci` (`69/69` en 20 suites), `npm run typecheck` (4 workspaces), `npm run lint`, `npm run format:check`, `npm run test:web` (`1280 × 800` y `390 × 844`) y `npm run test:local-supabase` en CI. El recuento ampliado utilizado para la aceptación de cierre por el Product Owner el 30 de noviembre de 2026 (`34` pruebas API y `9` admin) se detalla en la sección `Incremento y cierre`.
- **Aceptación y límites del cierre:** el Product Owner acepta el incremento el 30 de noviembre de 2026 sobre el alcance y la evidencia de este registro. La validación nativa Android API 36 y la aceptación de producto quedan registradas abajo; la validación nativa iOS es la excepción específica de Sprint 8 por falta de macOS/Xcode. El uso de datos reales, la retención institucional y un entorno gestionado siguen fuera del incremento y no se consideran validados.

## Incremento y cierre

- **Gestión de incidencias y cola de trabajo (`HU-054`):** la aplicación de administración (`apps/admin`) dispone de autenticación con roles de servidor (`manager` y `admin`), cola de incidencias filtrable por estado y categoría, separación entre prioridad percibida y oficial, y panel de detalle con previsualización de evidencias protegidas.
- **Transiciones de estado y respuestas al informante (`HU-055`):** el API y el panel aplican una máquina de estados determinista con control de concurrencia optimista (`expectedRevision`). El informante puede consultar el estado actualizado de sus incidencias desde la web y el móvil sin acceso a notas internas ni identificadores de moderación privada.
- **Confirmación de incidencias activas (`HU-056`):** los usuarios pueden confirmar que un problema persiste desde su detalle propio o la vista pública; el sistema registra una confirmación vigente por cuenta con caducidad a 30 días y expone el total agregado en el feed y en la cola de gestión.
- **Auditoría inmutable y trazabilidad (`HU-077`, `HU-097`):** todas las acciones de gestión, transiciones, accesos a evidencias y publicaciones generan eventos de auditoría no modificables con esquema saneado (sin contraseñas, tokens ni PII) consultables exclusivamente por el rol `admin` desde `AuditLogView`.
- **Batería de pruebas de cierre empleada en la aceptación del Product Owner (corte de cierre `PR #77` `95ef75a`, 29/11/2026, y `PR #76` `429864a`, 30/11/2026 — amplia la medición previa de `PR #73` `e05c327` sin regresiones):**
  - `npm run api:test` (`apps/api`, `29–30/11/2026`): 11 suites y 34 pruebas pasando con `tsx --test` (AuthGuard, RolesGuard, contratos compartidos, validación multipart, saneamiento de auditoría y máquina de estados; amplia las 10 suites / 26 pruebas registradas en `PR #73`).
  - `npm run admin:test` (`apps/admin`, `29–30/11/2026`): 4 suites y 9 pruebas pasando con `tsx --test` (capacidades de rol, precondiciones de transición y cliente API BFF; amplia las 2 suites / 5 pruebas registradas en `PR #73`).
  - `npm run test:ci` (`apps/mobile`, `28–30/11/2026`, `PR #73` / `#76`): 20 suites y 69 pruebas pasando en Jest, cubriendo seguimiento propio y confirmaciones (`IncidentsScreen.test.tsx` e `IncidentFollowUp.tsx`).
  - `npm run typecheck`: 0 errores en los 4 workspaces (`@unimovil/admin`, `@unimovil/api`, `@unimovil/mobile` y `@unimovil/contracts`).
  - `npm run lint`: 0 errores ESLint en todo el monorepo.
  - `npm run admin:build`: compilación limpia con Vite 7.
- **Empaquetado y plataformas:**
  - `npm run export:web` y `npm run test:web`: comprobación en Chromium de escritorio (`1280 × 800`) y móvil estrecho (`390 × 844`), validando búsqueda, rutas peatonales, paradas EMT y navegación en `/incidents`.
  - `npm run export:android`: empaquetado JavaScript verificado (1.897 módulos empaquetados en bundle Hermes de 7 MB en `dist/` con metadatos correctos).
- **Límites documentados y excepciones:**
  - La comprobación nativa iOS permanece como excepción documentada por indisponibilidad de hardware macOS y Xcode; `export:ios` comprueba el bundle JavaScript.
  - La comprobación manual en emulador físico Android (API 36) se complementa con la exportación Hermes verificada.
  - Las identidades, incidencias y eventos de auditoría son sintéticos y locales; la apertura de un entorno de producción gestionado y la retención real quedan sujetas a futura política institucional.

### Sprint Review

El incremento integrado en `main` (`PR #65`, `#66`, `#70`, `#71`, `#72`, `#73`, `#74` y `#76`) fue inspeccionado y aceptado por el Product Owner el 30 de noviembre de 2026 sobre la batería de cierre y con las excepciones iOS y de entorno sintético documentadas en este cierre.

### Sprint Retrospective

**Estado: sin registro.** No consta un acta de retrospectiva contemporánea en [`docs/meetings/`](../../meetings/) atribuible al cierre del Sprint 8 ni una acción de mejora de proceso cerrada en esa iteración. Conforme al acuerdo de la Revisión Técnica Formal del 30 de noviembre de 2026 (`M-02`, [acta RTF](../../meetings/2026-11-30-rtf-unimovil-grupo-6.md)), en la siguiente retrospectiva (cierre del Sprint 10) el Scrum Master y Developers (`Pedro Cespón` y `David Candales`) dejarán registrada una mejora concreta sobre trazabilidad de cierre (recuentos por SHA, riesgos y enlaces de índice) indicando responsable de seguimiento y Sprint de evaluación.
