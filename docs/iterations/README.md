# Iteraciones

Los planes y resultados de los Sprints se versionan en esta carpeta. Todos siguen una estructura común: Sprint Goal y valor, Sprint Backlog, alcance y decisiones, responsabilidades por rol, plan de trabajo, riesgos, verificación y, para los Sprints cerrados, incremento y cierre. La [plantilla de Sprint](sprint-template.md) sirve de base para nuevos planes.

## Sprints completados

Los incrementos de los Sprints 1–7 se integraron mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los incrementos de los Sprints 8–12 y sus cierres se enlazan en sus registros. Cada plan conserva las comprobaciones realizadas y sus límites, incluidos los entornos y las excepciones de validación que correspondan.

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
| 11     | Transporte, importación GTFS y salud de fuentes            | [Plan, verificación y cierre con excepción nativa](sprint-11/README.md)  |
| 12     | Preferencias, rutas compartidas y notificaciones           | [Plan, verificación y cierre con excepción nativa](sprint-12/README.md)  |

## Estado actual

Los Sprints 1–12 están cerrados. El Sprint 12 se aceptó el 12/12/2026 tras pasar los checks requeridos de la [PR #109](https://github.com/ddavid07/UniMovil/pull/109), incluida la integración con Supabase local. La validación nativa Android/iOS no se ejecutó y el riesgo residual se registra en su plan. No consta una retrospectiva de Sprint 12.

## Sprint 13 — estado actual

El refinamiento del Product Owner de `HU-094`, `HU-095`, `HU-096` y `HU-098` está registrado en el [plan del Sprint 13](sprint-13/README.md). Están integrados en `main` los cortes de resiliencia (`HU-094`, `#115`), accesibilidad y mapa/rutas (`HU-095`, `#116`) y builds reproducibles, matriz web Firefox/WebKit y CI nativa Android/simulador iOS (`ADR-0024`, [PR #117](https://github.com/ddavid07/UniMovil/pull/117), [evidencia de CI](sprint-13/build-evidence.md)). El cuarto corte completa `/help` (`HU-096`, `HU-098`), las pruebas de conservación en actualización (`HU-098.4`) y las [notas de versión `0.1.0`](../development/release-notes.md). Permanecen abiertos `HU-096.3`/`HU-096.4` (a falta de canal de soporte aprobado), los recorridos manuales con lectores de pantalla en dispositivo y la aceptación final del Product Owner.

- [Sprint 13 — resiliencia, accesibilidad y preparación de versión](sprint-13/README.md)

## Planes propuestos

- [Sprint 14 — pulido visual, tokens de diseño y accesibilidad AA](sprint-14/README.md) (cuatro cortes integrados, con [resultados y validaciones pendientes](sprint-14/verification.md), pendiente de decisión del Product Owner).

Las actas de reuniones se mantienen en [`../meetings/`](../meetings/) y registran únicamente reuniones celebradas; los planes de Sprint no las sustituyen.
