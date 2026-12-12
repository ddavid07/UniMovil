# Backlog del producto

El Product Backlog es la lista ordenada y evolutiva del trabajo de UniMovil. El Product Owner responsable es **Daniel David (@ddavid07)**. La tabla maestra conserva el historial de trabajo de los Sprints 1–12 y ordena el trabajo pendiente por prioridad, incluido el refinamiento de Sprint 13.

## Fuente de verdad

- [Product Backlog](product-backlog.md): orden, prioridad, estado, Sprint o corte y evidencia.
- [Historias de usuario](../requirements/user-stories/README.md): tarjeta, criterios de aceptación, reglas y dependencias.
- [Planes y resultados de Sprint](../iterations/README.md): alcance seleccionado, comprobaciones y límites de cada incremento.

No se duplican aquí los criterios completos: cada elemento enlaza con su ficha. La prioridad se toma de esa ficha; HU-099 permanece por acordar.

## Organización y orden

- La primera sección conserva las historias trabajadas en los Sprints 1–7; las historias de los Sprints 8–12 permanecen en las tablas de prioridad con su estado cerrado y evidencia para mantener la trazabilidad.
- Los números expresan la ordenación del backlog. La prioridad orienta la importancia funcional, pero no reemplaza el orden que mantiene el Product Owner.
- Los Sprints 8–12 están cerrados con aceptación de producto y sus límites de validación registrados. Sprint 10 está integrado en `main` (`#86`, `#87`, `#89`, `#92`); Sprint 11 integra el flujo GTFS (`#97`–`#100`); Sprint 12 integra preferencias, enlaces y notificaciones en la [PR #109](https://github.com/ddavid07/UniMovil/pull/109). Sus checks requeridos, incluida la integración con Supabase local, pasaron; la excepción nativa Android/iOS queda limitada a ese Sprint. HU-094, HU-095, HU-096 y HU-098 están refinadas por el Product Owner para Sprint 13; selección, implementación y validación siguen pendientes.
- La columna Puntos usa un guion cuando el repositorio no registra un valor vigente para esa historia. No se heredan valores de un backlog anterior.

## Estados y evidencia

- **Implementada y publicada:** el trabajo está incluido en `main`; la fila remite al resultado del Sprint que documenta alcance y comprobaciones.
- **Corte implementado, historia abierta:** hay comportamiento útil publicado, pero queda un criterio, una fuente o una validación pendiente. HU-024 y HU-097 conservan expresamente esta condición.
- **Cerrada en Sprint 12:** incremento integrado y aceptado; el plan registra sus comprobaciones, excepción nativa y riesgo residual.
- **Refinada por el Product Owner para Sprint 13:** criterios y reglas de producto aclarados; la selección de los Developers, la capacidad, implementación y evidencia aún están pendientes.
- **Fuera del horizonte actual:** no está propuesta para un Sprint; su finalidad, privacidad o fuente de datos necesita resolverse antes de priorizarla.

La publicación del código no convierte automáticamente en satisfechos los criterios pendientes ni implica que exista un servicio de producción. Las incidencias de prueba usan datos sintéticos, y las excepciones de validación nativa iOS se describen en los planes correspondientes.

## Mantenimiento

- Mantener las prioridades sincronizadas con las fichas de historias y revisar el orden cuando cambien el valor, las dependencias o la evidencia disponible.
- Cuando una historia no satisfaga todos sus criterios, conservarla abierta o registrar el corte entregado; no declararla terminada solo porque exista código.
- Actualizar el backlog y las referencias de Sprint en el mismo cambio que modifique estado, alcance o evidencia.
- La descomposición técnica y la confirmación de capacidad pertenecen a Sprint Planning; las actas se registran solo cuando se celebren reuniones reales.
