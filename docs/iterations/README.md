# Iteraciones

Los planes y resultados de los Sprints se versionan en esta carpeta. Todos siguen una estructura común: Sprint Goal y valor, Sprint Backlog, alcance y decisiones, responsabilidades por rol, plan de trabajo, riesgos, verificación y, para los Sprints cerrados, incremento y cierre. La [plantilla de Sprint](sprint-template.md) sirve de base para nuevos planes.

## Sprints completados

Los incrementos de los Sprints 1–7 se integraron mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los incrementos de los Sprints 8–10 y sus cierres se enlazan en sus registros. Cada plan conserva las comprobaciones realizadas y sus límites, incluidos los entornos y las excepciones de validación que correspondan.

| Sprint | Objetivo                                                   | Registro                                                                 |
| ------ | ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1      | Fundamentos y primer flujo de mapa y búsqueda              | [Plan, verificación y cierre](sprint-01/README.md)                       |
| 2      | Ubicación actual y filtros del mapa                        | [Plan, verificación y cierre](sprint-02/README.md)                       |
| 3      | Cliente público web, servicios cercanos y rutas peatonales | [Plan, verificación y cierre](sprint-03/README.md)                       |
| 4      | Transporte público y rutas multimodales                    | [Plan, verificación y cierre](sprint-04/README.md)                       |
| 5      | Accesibilidad y recursos de movilidad                      | [Plan, verificación y cierre](sprint-05/README.md)                       |
| 6      | Cuentas, privacidad y favoritos                            | [Plan, verificación y cierre](sprint-06/README.md)                       |
| 7      | Comunicación y consulta de incidencias                     | [Plan, verificación y cierre](sprint-07/README.md)                       |
| 8      | Gestión de incidencias, auditoría y seguimiento propio     | [Plan, verificación y cierre](sprint-08/README.md)                       |
| 9      | Avisos oficiales, restricciones y afección a rutas         | [Plan, verificación y cierre](sprint-09/README.md)                       |
| 10     | Administración del catálogo, accesibilidad y permisos      | [Plan, verificación y cierre con excepción Android](sprint-10/README.md) |

## Sprint en preparación

El Sprint 10 está cerrado con aceptación del Product Owner el 02/12/2026. La validación nativa Android queda como excepción documentada; los checks de CI y la integración de Supabase local pasaron en PR #92. Sprint 11 tiene refinamiento del Product Owner registrado y sigue como candidato pendiente de Sprint Planning y selección.

- [Sprint 11 — transporte, importación y salud de fuentes](sprint-11/README.md)

## Planes propuestos

Sprint 11 está refinado por el Product Owner, pero aún pendiente de Sprint Planning y selección. Sprints 12–13 siguen pendientes de refinamiento y decisión antes de iniciar su implementación.

- [Sprint 11 — transporte, importación y salud de fuentes](sprint-11/README.md)
- [Sprint 12 — preferencias, rutas guardadas y notificaciones](sprint-12/README.md)
- [Sprint 13 — resiliencia, accesibilidad y preparación de versión](sprint-13/README.md)

Las actas de reuniones se mantienen en [`../meetings/`](../meetings/) y registran únicamente reuniones celebradas; los planes de Sprint no las sustituyen.
