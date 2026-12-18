# Iteraciones

Los planes y resultados de los Sprints se versionan en esta carpeta. Todos siguen una estructura común: Sprint Goal y valor, Sprint Backlog, alcance y decisiones, responsabilidades por rol, plan de trabajo, riesgos, verificación y, para los Sprints cerrados, incremento y cierre. La [plantilla de Sprint](sprint-template.md) sirve de base para nuevos planes.

## Sprints completados

Los incrementos de los Sprints 1–7 se integraron mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los incrementos de los Sprints 8–14 y sus cierres se enlazan en sus registros. Cada plan conserva las comprobaciones realizadas y sus límites, incluidos los entornos y las excepciones de validación que correspondan.

| Sprint | Objetivo                                                   | Registro                                                                       |
| ------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1      | Fundamentos y primer flujo de mapa y búsqueda              | [Plan, verificación y cierre](sprint-01/README.md)                             |
| 2      | Ubicación actual y filtros del mapa                        | [Plan, verificación y cierre](sprint-02/README.md)                             |
| 3      | Cliente público web, servicios cercanos y rutas peatonales | [Plan, verificación y cierre](sprint-03/README.md)                             |
| 4      | Transporte público y rutas multimodales                    | [Plan, verificación y cierre](sprint-04/README.md)                             |
| 5      | Accesibilidad y recursos de movilidad                      | [Plan, verificación y cierre](sprint-05/README.md)                             |
| 6      | Cuentas, privacidad y favoritos                            | [Plan, verificación y cierre](sprint-06/README.md)                             |
| 7      | Comunicación y consulta de incidencias                     | [Plan, verificación y cierre](sprint-07/README.md)                             |
| 8      | Gestión de incidencias, auditoría y seguimiento propio     | [Plan, verificación y cierre](sprint-08/README.md)                             |
| 9      | Avisos oficiales, restricciones y afección a rutas         | [Plan, verificación y cierre](sprint-09/README.md)                             |
| 10     | Administración del catálogo, accesibilidad y permisos      | [Plan, verificación y cierre con excepción Android e iOS](sprint-10/README.md) |
| 11     | Transporte, importación GTFS y salud de fuentes            | [Plan, verificación y cierre con excepción nativa](sprint-11/README.md)        |
| 12     | Preferencias, rutas compartidas y notificaciones           | [Plan, verificación y cierre con excepción nativa](sprint-12/README.md)        |
| 13     | Resiliencia, accesibilidad y preparación de versión        | [Plan, verificación y cierre con excepciones aceptadas](sprint-13/README.md)   |
| 14     | Pulido visual, tokens de diseño AA y mejoras UX            | [Plan, verificación y cierre con excepción limitada](sprint-14/README.md)      |

## Estado actual

Los Sprints 1–7 se cerraron localmente y se integraron mediante PR `#50` sin un registro formal de aceptación del Product Owner (como declara el propio [Sprint 2](sprint-02/README.md)); los Sprints 8–14 figuran cerrados por aceptación de producto del Product Owner, con los criterios pendientes y límites descritos en sus planes. El Sprint 13 se aceptó el 16/12/2026 e integró su cierre mediante PR `#134` (`513a1e4`); mantiene criterios abiertos de `HU-095`, `HU-096` y `HU-098`. El Sprint 14 se aceptó el 18/12/2026 con T8 parcial; `HU-095.4` y la comprobación nativa de `HU-100.2` permanecen abiertas. Estas decisiones de aceptación no se presentan como reuniones. En el repositorio y la Wiki accesibles no se localizaron actas de Sprint Review o retrospectiva para los Sprints 1–14 ni registros de Daily Scrum; las actas de [Reuniones](../meetings/) corresponden a revisiones técnicas formales.

Las actas de reuniones se mantienen en [`../meetings/`](../meetings/) y registran únicamente reuniones celebradas; los planes de Sprint no las sustituyen.
