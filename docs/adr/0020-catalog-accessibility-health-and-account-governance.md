# ADR-0020: gobierno editorial del catálogo, certeza de accesibilidad, salud de datos y roles administrativos

- **Estado:** Aceptada
- **Fecha:** 2026-11-30
- **Decisores:** Equipo UniMovil
- **Relacionado con:** ADR-0002, ADR-0003, ADR-0004, ADR-0008, ADR-0014, ADR-0015, ADR-0017 y ADR-0019

## Contexto

Las historias `HU-070`, `HU-071`, `HU-073`, `HU-075` y `HU-076` (Sprint 10) sustituyen la edición estática del catálogo por gestión persistida en API y panel separado (`apps/admin`), manteniendo la publicación explícita, la integridad referencial entre categorías y lugares, los estados de certeza de accesibilidad (`ADR-0017`), el control de caducidad documental y la administración segura de cuentas y roles (`manager` y `admin`).

## Decisión

- **Modelo editorial de doble proyección (`working` frente a `published_snapshot`):** las tablas `unimovil.catalog_categories`, `unimovil.catalog_places` y `unimovil.accessibility_resources` conservan los campos editables de trabajo separados del último snapshot JSONB publicado (`published_snapshot`). Crear o editar un registro incrementa `revision` y activa `has_pending_changes`, sin alterar las vistas públicas (`unimovil.public_catalog_categories`, `unimovil.public_catalog_places`, `unimovil.public_accessibility_resources`) hasta ejecutar una publicación explícita autorizada (`POST .../publish`).
- **Desactivación lógica con preservación referencial y bloqueo por uso:** se revoca `DELETE` al rol `unimovil_runtime` sobre todas las tablas del catálogo y roles. Desactivar un registro exige motivo obligatorio (`deactivation_reason`), retira `published_snapshot` y excluye el elemento de las vistas públicas manteniendo su `id`, `public_id` y la auditoría. Una categoría no puede desactivarse (`409 CATEGORY_IN_USE`) mientras existan lugares no desactivados que la referencien en estado actual o publicado; tampoco puede publicarse un lugar cuya categoría siga en borrador o desactivada (`409 CATEGORY_INACTIVE`).
- **Certeza de accesibilidad (`ADR-0017`) y degradación por caducidad:** todo recurso nuevo en `accessibility_resources` nace con `certainty_status = 'unknown'`. El paso a `confirmed` exige evidencia referenciada (`evidence_reference`) y origen distinto de `community_osm` (`OSM_INSUFFICIENT_FOR_CONFIRMED`), validado tanto en servicio como mediante restricción `CHECK` en PostgreSQL. El estado `affected` requiere descripción y ventana temporal comprobable (`restriction_expires_at`). Al superar `90` días desde `checked_at` (o una vigencia menor indicada por `source_expires_at` o `restriction_expires_at`), las consultas públicas y administrativas degradan automáticamente la certeza efectiva a `unknown` sin inferir accesibilidad ni resolución. Para lugares se aplica una vigencia máxima por defecto de `365` días salvo vencimiento anterior de la fuente, y las categorías no caducan automáticamente por tiempo (`HU-075.2`).
- **Salud de datos separada de la vista pública (`HU-075`):** `unimovil.catalog_data_sources` y las columnas administrativas `sync_error_message` / `last_sync_error_at` registran errores internos de sincronización, fecha de última actualización (`updated_at`), fecha de última comprobación (`checked_at`) y próxima revisión (`review_due_at`), restringidas al rol `manager`/`admin` mediante RLS y sin exposición en `/catalog/*`.
- **Gobierno de cuentas y protección atómica del último administrador (`HU-076`):** se amplía `unimovil.account_roles` con `account_status` (`active`, `blocked`, `deactivated`), motivo, responsable y `revision`, admitiendo `role IN ('user', 'manager', 'admin')`. Solo un `admin` activo puede consultar o mutar `/admin/accounts*`. `AuthService` consulta el rol y estado actual en cada petición Bearer o cookie web, y `RolesGuard` deniega de inmediato operaciones administrativas cuando `account_status <> 'active'` (`ACCOUNT_INACTIVE`). Las mutaciones de rol y estado adquieren bloqueo transaccional (`pg_advisory_xact_lock` + `FOR UPDATE`) para impedir retirar, bloquear o desactivar al último `admin` activo (`409 LAST_ADMIN_PROTECTED`) incluso ante peticiones concurrentes.
- **Auditoría inmutable y privacidad (`HU-077`, `HU-097`):** `unimovil.incident_audit_events` amplía sus acciones y tipos de entidad para cubrir categorías, lugares, accesibilidad, fuentes y gobierno de cuentas mediante lista blanca de campos primitivos, evitando almacenar correos completos, tokens, contraseñas o cargas de petición.

## Alternativas consideradas

- **Sobrescribir en vivo los registros públicos al editar:** descartada porque rompería `HU-070.2` y `HU-071.4` (la revisión no debe publicarse implícitamente al editar).
- **Tabla separada de borradores por entidad:** descartada en este corte para evitar duplicar índices espaciales PostGIS y migraciones complejas manteniendo la misma semántica con `published_snapshot` y bloqueo optimista por `expectedRevision`.
- **Comprobar el último administrador solo en cliente o sin bloqueo transaccional:** descartada porque dos peticiones simultáneas podrían dejar la plataforma sin ningún administrador activo.

## Consecuencias

- **Esquema y API:** la migración Drizzle `0006_catalog_accessibility_health_and_roles.sql` añade las cuatro tablas, las tres vistas públicas con `security_barrier` y `security_invoker`, las restricciones `CHECK`, los permisos mínimos en `scripts/setup-local-db-role.mjs`, el seed base en `scripts/seed-local-incidents.mjs` y los módulos NestJS bajo `apps/api/src/catalog/` y `apps/api/src/accounts/`.
- **Panel administrativo:** `apps/admin` incorpora flujos separados para **Catálogo y categorías**, **Accesibilidad**, **Estado de datos** y **Cuentas y roles** (solo `admin`) con estados de carga, error recuperable, vacío y vista previa pública.
- **Consumo público en clientes (`T5`, integrado en `main` mediante `#89`):** el cliente móvil/web consume `/catalog/categories`, `/catalog/places` y `/catalog/accessibility` mediante `catalogRepository` con respaldo de `Modo A` ante fallos de red (`campus-places.json`, `defaultCategories` y accesibilidad desconocida) mientras respeta respuestas válidas vacías; el contrato público `PublicAccessibilityResource` transporta la certeza efectiva en `certaintyStatus`.
- **Trabajo de cierre del incremento:** la ejecución de `test:local-supabase` en el job Docker de CI sobre la PR de cierre, la validación nativa en dispositivo/emulador Android (con excepción iOS documentada si persiste la ausencia de macOS/Xcode), la aceptación formal del Product Owner y el acta de retrospectiva forman los pasos finales (`T9`) del Sprint 10. Hasta aprobar una política institucional de retención y hosting, todo el entorno continúa operando con datos sintéticos locales.

## Referencias

- [HU-070, HU-071, HU-073, HU-075 y HU-076](../requirements/user-stories/07-administration-and-data.md)
- [Plan del Sprint 10](../iterations/sprint-10/README.md)
- [ADR-0017 — Certeza de datos de accesibilidad](0017-accessibility-data-confidence.md)
- [ADR-0019 — Ciclo de vida y vigencia de avisos oficiales](0019-official-notices-lifecycle-and-routing-bounds.md)
