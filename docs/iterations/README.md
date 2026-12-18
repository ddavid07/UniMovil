# Iteraciones

Los planes y resultados de los Sprints se versionan en esta carpeta. Todos siguen una estructura común: Sprint Goal y valor, Sprint Backlog, alcance y decisiones, responsabilidades por rol, plan de trabajo, riesgos, verificación y, para los Sprints cerrados, incremento y cierre. La [plantilla de Sprint](sprint-template.md) sirve de base para nuevos planes.

## Sprints completados

Los incrementos de los Sprints 1–7 se integraron mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los incrementos de los Sprints 8–12 y sus cierres se enlazan en sus registros. Cada plan conserva las comprobaciones realizadas y sus límites, incluidos los entornos y las excepciones de validación que correspondan.

| Sprint | Objetivo                                                   | Registro                                                                     |
| ------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1      | Fundamentos y primer flujo de mapa y búsqueda              | [Plan, verificación y cierre](sprint-01/README.md)                           |
| 2      | Ubicación actual y filtros del mapa                        | [Plan, verificación y cierre](sprint-02/README.md)                           |
| 3      | Cliente público web, servicios cercanos y rutas peatonales | [Plan, verificación y cierre](sprint-03/README.md)                           |
| 4      | Transporte público y rutas multimodales                    | [Plan, verificación y cierre](sprint-04/README.md)                           |
| 5      | Accesibilidad y recursos de movilidad                      | [Plan, verificación y cierre](sprint-05/README.md)                           |
| 6      | Cuentas, privacidad y favoritos                            | [Plan, verificación y cierre](sprint-06/README.md)                           |
| 7      | Comunicación y consulta de incidencias                     | [Plan, verificación y cierre](sprint-07/README.md)                           |
| 8      | Gestión de incidencias, auditoría y seguimiento propio     | [Plan, verificación y cierre](sprint-08/README.md)                           |
| 9      | Avisos oficiales, restricciones y afección a rutas         | [Plan, verificación y cierre](sprint-09/README.md)                           |
| 10     | Administración del catálogo, accesibilidad y permisos      | [Plan, verificación y cierre con excepción Android](sprint-10/README.md)     |
| 11     | Transporte, importación GTFS y salud de fuentes            | [Plan, verificación y cierre con excepción nativa](sprint-11/README.md)      |
| 12     | Preferencias, rutas compartidas y notificaciones           | [Plan, verificación y cierre con excepción nativa](sprint-12/README.md)      |
| 13     | Resiliencia, accesibilidad y preparación de versión        | [Plan, verificación y cierre con excepciones aceptadas](sprint-13/README.md) |

## Estado actual

Los Sprints 1–14 están cerrados por aceptación del Product Owner, con las limitaciones documentadas en cada plan. El Sprint 13 se aceptó el 16/12/2026 y su cierre quedó integrado mediante la PR #134 tras pasar CI, sobre el incremento base hasta `b70d2e5`; mantiene abiertos los criterios sin evidencia suficiente de `HU-095`, `HU-096` y `HU-098`, detallados en el [plan y cierre](sprint-13/README.md). No consta acta de Sprint Review o retrospectiva para el Sprint 13.

## Sprint 13 — estado actual

El registro del Sprint 13 contiene el refinamiento, los incrementos integrados y la decisión final del Product Owner, con límites y trabajo pendiente trazados al backlog.

## Sprint 14 cerrado

- [Sprint 14 — pulido visual, tokens de diseño y accesibilidad AA](sprint-14/README.md): aceptación del incremento el 18/12/2026 con excepción limitada. T8 queda parcial y `HU-095.4` y la verificación nativa de `HU-100.2` siguen abiertas.

Las actas de reuniones se mantienen en [`../meetings/`](../meetings/) y registran únicamente reuniones celebradas; los planes de Sprint no las sustituyen.
