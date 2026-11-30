# Sprint 10 — administración del catálogo y sus permisos

- **Estado:** Decisión de realizar Sprint 10 confirmada y refinamiento funcional de Product Owner completado; corte backend y panel administrativo implementado en ramas locales (`feat/sprint-10-api-catalog-roles` y `feat/sprint-10-admin-management-ui`: dos primeras responsabilidades de Developers). Queda pendiente la tercera responsabilidad (`T5`: consumo publicado en cliente móvil y web público), la ejecución en Supabase CI y los builds/validación de plataforma del Incremento completo.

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

HU-077 y HU-097, trabajadas en el Sprint 8, son capacidades de soporte para los cambios de este Sprint. El refinamiento del Product Owner no significa que la implementación haya comenzado.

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

| ID  | Actividad y entregable                                                                                                                                                                                   | Depende de                 | Área funcional        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------- |
| T1  | Product Owner: definir campos y reglas de borrador/publicación/desactivación y matriz funcional de roles (refinado); Developers: concretar validación y diseño técnico antes de implementar.             | Historias + Sprints 6–8    | PO + Developers       |
| T2  | Diseñar esquema de categorías, lugares, accesos y estados; definir cómo se relacionan con la auditoría existente.                                                                                        | T1                         | API/datos             |
| T3  | Implementar endpoints de consulta pública y mutación administrativa con validación, autorización y paginación.                                                                                           | T2                         | API/seguridad         |
| T4  | Implementar panel conectado a la API para filtrar, crear, editar, previsualizar, publicar y desactivar registros.                                                                                        | T3                         | Admin                 |
| T5  | Integrar cambios publicados en catálogo, fichas y mapa de los clientes móvil y web; distinguir borrador, publicado, desactivado y desactualizado sin exponer borradores.                                 | T3, T4                     | Clientes públicos     |
| T6  | Implementar vista de salud con fuente, actualización, comprobación, estado y errores; aplicar los umbrales PO de 365 días (lugares) y 90 días (accesibilidad) respetando vigencias más cortas de origen. | T2, política PO de validez | API/admin             |
| T7  | Probar permisos, integridad referencial, doble edición, último administrador, publicación y auditoría.                                                                                                   | T3–T6                      | Calidad               |
| T8  | Revisar accesibilidad del panel y cliente web, build web, builds Android/iOS, documentación de operadores y CI; actualizar fuentes y ADR en la misma PR.                                                 | T7                         | Calidad/documentación |
| T9  | Inspeccionar el Incremento, adaptar backlog y registrar el estado de cada criterio con evidencia.                                                                                                        | T8                         | Scrum Team            |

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

### Avance registrado del corte implementado (`T1`–`T4`, `T6`, `T7` parcial)

- **Decisiones y contratos:** [ADR-0020](../../adr/0020-catalog-accessibility-health-and-account-governance.md) y esquemas compartidos en `packages/contracts/src/catalog.ts`, `packages/contracts/src/account-governance.ts` y `packages/contracts/src/incident-management.ts`.
- **Persistencia, permisos y API:** migración Drizzle `0006_catalog_accessibility_health_and_roles.sql`, ampliación de `unimovil.account_roles`, vistas públicas `public_catalog_categories`, `public_catalog_places` y `public_accessibility_resources` con `security_barrier` + `security_invoker`, servicios en `apps/api/src/catalog/` y `apps/api/src/accounts/`, revocación de `DELETE` en `scripts/setup-local-db-role.mjs`, seed inicial en `scripts/seed-local-incidents.mjs` y comprobaciones e2e en `scripts/test-local-supabase.mjs`.
- **Panel administrativo (`apps/admin`):** secciones **Catálogo**, **Accesibilidad**, **Estado de datos** y **Cuentas y roles** (solo `admin`) con vista previa pública, bloqueo optimista (`expectedRevision`), desactivación lógica con motivo y estados de carga, error recuperable y vacío.
- **Comprobación local ejecutada en esta rama:** Prettier (archivos modificados), `npm run lint`, `npm run typecheck` (4 workspaces), `npm run api:test` (48 pruebas en 14 suites), `npm run admin:test` (16 pruebas en 5 suites), `npm run admin:build` y `npm run test:ci` (92 pruebas en 23 suites) en verde. Quedan pendientes la ejecución real de `test:local-supabase` (requiere stack Docker/Supabase), `T5` en móvil/web público, `test:web` actualizado y la validación nativa de plataforma antes de cerrar el Sprint 10.
