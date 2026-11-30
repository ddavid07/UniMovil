# Iteraciones

Los planes y resultados de los Sprints se versionan en esta carpeta. Todos siguen una estructura común: Sprint Goal y valor, Sprint Backlog, alcance y decisiones, responsabilidades por rol, plan de trabajo, riesgos, verificación y, para los Sprints cerrados, incremento y cierre. La [plantilla de Sprint](sprint-template.md) sirve de base para nuevos planes.

## Sprints completados

Los incrementos de los Sprints 1–7 se integraron mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los incrementos de los Sprints 8–9 y sus cierres se enlazan en sus registros. Cada plan conserva las comprobaciones realizadas y sus límites, incluidos los entornos y las excepciones de validación que correspondan.

| Sprint | Objetivo                                                   | Registro                                           |
| ------ | ---------------------------------------------------------- | -------------------------------------------------- |
| 1      | Fundamentos y primer flujo de mapa y búsqueda              | [Plan, verificación y cierre](sprint-01/README.md) |
| 2      | Ubicación actual y filtros del mapa                        | [Plan, verificación y cierre](sprint-02/README.md) |
| 3      | Cliente público web, servicios cercanos y rutas peatonales | [Plan, verificación y cierre](sprint-03/README.md) |
| 4      | Transporte público y rutas multimodales                    | [Plan, verificación y cierre](sprint-04/README.md) |
| 5      | Accesibilidad y recursos de movilidad                      | [Plan, verificación y cierre](sprint-05/README.md) |
| 6      | Cuentas, privacidad y favoritos                            | [Plan, verificación y cierre](sprint-06/README.md) |
| 7      | Comunicación y consulta de incidencias                     | [Plan, verificación y cierre](sprint-07/README.md) |
| 8      | Gestión de incidencias, auditoría y seguimiento propio     | [Plan, verificación y cierre](sprint-08/README.md) |
| 9      | Avisos oficiales, restricciones y afección a rutas         | [Plan, verificación y cierre](sprint-09/README.md) |

## Sprint en curso

Sprint 10 cuenta con refinamiento funcional del Product Owner (`#85`), implementación integrada en `main` de API/esquema (`#86`), panel `apps/admin` (`#87`) y consumo público móvil/web (`#89`), y verificación/documentación completadas en rama de cierre (`T7`–`T8`), quedando pendiente únicamente el cierre formal (`T9`: ejecución en CI Docker Supabase, validación nativa Android / excepción iOS, revisión del Product Owner y retrospectiva).

- [Sprint 10 — administración del catálogo y sus permisos](sprint-10/README.md)

## Planes propuestos

Los Sprints 11–13 siguen siendo propuestas sujetas a refinamiento y selección antes de iniciar cada uno.

- [Sprint 11 — transporte, importación y salud de fuentes](sprint-11/README.md)
- [Sprint 12 — preferencias, rutas guardadas y notificaciones](sprint-12/README.md)
- [Sprint 13 — resiliencia, accesibilidad y preparación de versión](sprint-13/README.md)

Las actas de reuniones se mantienen en [`../meetings/`](../meetings/) y registran únicamente reuniones celebradas; los planes de Sprint no las sustituyen.
