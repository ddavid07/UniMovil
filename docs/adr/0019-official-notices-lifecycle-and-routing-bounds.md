# ADR-0019: ciclo de vida, vigencia y límites cartográficos de avisos oficiales

- **Estado:** Aceptada
- **Fecha:** 2026-11-28
- **Decisores:** Equipo UniMovil
- **Relacionado con:** ADR-0002, ADR-0003, ADR-0004, ADR-0014, ADR-0015 y ADR-0018

## Contexto

Las historias `HU-016`, `HU-057`, `HU-058` y `HU-059` (Sprint 9) permiten a los gestores redactar borradores, programar fechas de vigencia, publicar, editar y retirar avisos y restricciones del campus. Este flujo convive con el envío de incidencias ciudadanas (`ADR-0018`), pero tiene autoridad y reglas de visibilidad distintas: un aviso oficial requiere fuente identificable, ventana temporal en UTC (`starts_at` y `expires_at` opcional), ocultación automática fuera de vigencia y garantías de que una restricción no altere el cálculo de rutas sin delimitación y alcance confirmados.

## Decisión

- **Separación de incidencias y avisos:** las incidencias reportadas por usuarios (`unimovil.incidents`) nunca se convierten automáticamente en avisos ni cierres oficiales (`unimovil.notices`).
- **Ciclo de vida y estados efectivos:** todo aviso creado desde gestión nace como `draft` privado. Al publicar pasa a `published`, distinguiendo en servidor su estado efectivo según reloj UTC: `scheduled` cuando `starts_at > now()`, `active` dentro de vigencia (`starts_at <= now()` y sin caducar) y `expired` cuando `expires_at <= now()`. La vista pública `unimovil.public_notices` y los endpoints `GET /notices` solo devuelven avisos `published` en estado efectivo `active`.
- **Retirada con trazabilidad:** un aviso puede retirarse (`withdrawn`) antes o después de su caducidad indicando un motivo obligatorio. La retirada oculta inmediatamente el aviso al público y pasa el registro a modo solo lectura; se revoca `DELETE` al rol de ejecución `unimovil_runtime` para preservar la trazabilidad histórica.
- **Procedencia y límites sobre rutas:** todo aviso conserva `source_name` (y `source_reference` opcional) y restringe sus coordenadas opcionales a la cobertura aproximada del campus (`ADR-0008`). El indicador `affects_routing` solo se acepta cuando `is_restriction = true`, existe ubicación acotada (coordenadas dentro del campus o `place_id` del catálogo) y se adjunta `route_impact_note`.
- **Autorización, concurrencia y auditoría:** las mutaciones administrativas exigen rol `manager` o `admin` validado en servidor (`RolesGuard`), bloqueo optimista mediante `expectedRevision` (`409 Conflict` ante colisión) y registro inmutable en `unimovil.incident_audit_events` (`create_notice`, `update_notice`, `publish_notice`, `withdraw_notice` y `access_denied`) sin capturar texto libre sensible.

## Alternativas consideradas

- **Promocionar automáticamente incidencias a avisos oficiales:** descartada porque un reporte ciudadano sin validación de fuente y alcance provocaría falsos cierres.
- **Eliminar físicamente avisos retirados o caducados:** descartada porque rompería la trazabilidad exigida por `HU-059.4` y `HU-059.5`.
- **Activar desvíos de ruta para cualquier aviso textual:** descartada para evitar desvíos inconsistentes sin geometría o lugar delimitado ni nota explicativa.

## Consecuencias

- **La base de datos** incorpora la tabla `unimovil.notices`, restricciones `CHECK`, políticas RLS y la vista `unimovil.public_notices` en la migración Drizzle `0005_notices_and_audit_extension.sql`, ampliando los eventos auditables permitidos en `unimovil.incident_audit_events`.
- **Integración por fases del Sprint 9 (hallazgo RTF 06):** el primer corte (`PR #75`, versión `244cab3`) integró contratos compartidos, persistencia, endpoints públicos/administrativos, auditoría y el panel separado `apps/admin`; posteriormente (`PR #78` y `PR #77`, commit `95ef75a`) se integraron la pantalla pública `/notices` en móvil y web (`NoticesScreen`) y el banner de advertencia accesible en `RoutePlanner` cuando `affects_routing = true`.
- **Alcance vigente sobre el cálculo de rutas (`HU-016.4`):** cuando una restricción está confirmada y acotada (`affects_routing = true`, con `coordinates` o `place_id` y `route_impact_note`), el planificador informa al usuario mediante aviso de alerta y detalla el alcance sin bloquear automáticamente aristas del grafo peatonal mientras no exista geometría de tramo verificada. Si solo se conoce una zona aproximada o texto informativo, el aviso permanece en `/notices` sin alterar rutas.
- El entorno local continúa operando con cuentas y avisos sintéticos en Supabase local; el uso con avisos institucionales reales exige aprobación previa de fuente, responsables y política operativa.

## Referencias

- [HU-016 — Consultar cierres y restricciones en el mapa](../requirements/user-stories/02-campus-map-search-and-places.md)
- [HU-057, HU-058 y HU-059 — Publicación, consulta y administración de avisos](../requirements/user-stories/05-incidents-and-notices.md)
- [Plan del Sprint 9](../iterations/sprint-09/README.md)
- [ADR-0018 — Visibilidad y moderación de incidencias](0018-incident-visibility-and-moderation.md)
