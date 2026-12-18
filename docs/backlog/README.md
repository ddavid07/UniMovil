# Backlog del producto

El Product Backlog es la lista ordenada y evolutiva del trabajo de UniMovil. El Product Owner responsable es **Daniel David (@ddavid07)**. La tabla maestra conserva el historial de trabajo de los Sprints 1–14 y ordena el trabajo pendiente por prioridad.

## Fuente de verdad

- [Product Backlog](product-backlog.md): orden, prioridad, estado, Sprint o corte y evidencia.
- [Evolución histórica](history.md): línea base recuperable, historias añadidas o retiradas y estimaciones verificables.
- [Historias de usuario](../requirements/user-stories/README.md): tarjeta, criterios de aceptación, reglas y dependencias.
- [Planes y resultados de Sprint](../iterations/README.md): alcance seleccionado, comprobaciones y límites de cada incremento.

No se duplican aquí los criterios completos: cada elemento enlaza con su ficha. La prioridad se toma de esa ficha; HU-099 permanece por acordar.

## Organización y orden

- La primera sección conserva las historias trabajadas en los Sprints 1–7; las historias de los Sprints 8–14 permanecen en las tablas de prioridad con su estado actual y evidencia para mantener la trazabilidad.
- Los números expresan la ordenación del backlog. La prioridad orienta la importancia funcional, pero no reemplaza el orden que mantiene el Product Owner.
- Los Sprints 8–14 están cerrados con aceptación de producto y límites específicos registrados. Sprint 14 se aceptó con T8 parcial; `HU-095.4` y la comprobación nativa de `HU-100.2` siguen en el backlog. Los criterios abiertos de Sprint 13 también permanecen registrados; véase su [cierre](../iterations/sprint-13/README.md).
- La columna Puntos usa un guion cuando el repositorio no registra un valor vigente para esa historia. No se heredan valores de un backlog anterior.

## Estados y evidencia

- **Implementada y publicada:** el trabajo está incluido en `main`; la fila remite al resultado del Sprint que documenta alcance y comprobaciones.
- **Corte implementado, historia abierta:** hay comportamiento útil publicado y aceptado parcialmente, pero queda un criterio, una fuente o una validación pendiente (`HU-024`, `HU-095.4`, `HU-096.3/.4`, `HU-097`, `HU-098.4` física y parte nativa de `HU-100.2`).
- **Cerrada / aceptada en Sprint 8–14:** incremento integrado y aceptado por el Product Owner; el plan de cada Sprint registra sus comprobaciones, excepciones y riesgo residual.
- **Fuera del horizonte actual:** no está propuesta para un Sprint; su finalidad, privacidad o fuente de datos necesita resolverse antes de priorizarla (`HU-028`, `HU-078`, `HU-079`).

La publicación del código no convierte automáticamente en satisfechos los criterios pendientes ni implica que exista un servicio de producción. Las incidencias de prueba usan datos sintéticos, y las excepciones de validación nativa iOS se describen en los planes correspondientes.

## Mantenimiento

- Mantener las prioridades sincronizadas con las fichas de historias y revisar el orden cuando cambien el valor, las dependencias o la evidencia disponible.
- Cuando una historia no satisfaga todos sus criterios, conservarla abierta o registrar el corte entregado; no declararla terminada solo porque exista código.
- Actualizar el backlog y las referencias de Sprint en el mismo cambio que modifique estado, alcance o evidencia.
- La descomposición técnica y la confirmación de capacidad pertenecen a Sprint Planning; las actas se registran solo cuando se celebren reuniones reales.
