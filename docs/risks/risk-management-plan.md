# Plan de Reducción, Supervisión y Gestión del Riesgo

- **Proyecto:** UniMovil, plataforma de orientación y movilidad para el Campus de Moncloa de la UCM.
- **Equipo:** Equipo UniMovil.
- **Última revisión documental:** 18 de diciembre de 2026 (cierre de Sprint 14, verificación nativa pendiente y revisión de riesgos vigentes).
- **Ámbito:** incrementos aceptados de los Sprints 1–14 y riesgos residuales para el producto y su futura operación.
- **Método:** estrategia proactiva, análisis de probabilidad y consecuencia, priorización SQAS-SEI y acciones de reducción, supervisión y gestión (RSGR), según los [materiales de gestión de riesgos](../assets/course-materials/lecture-notes/topic-05-risk-management.pdf) y el [material de RSGR](../assets/course-materials/lecture-notes/topic-07-4-risk-management.pdf).

Los incrementos de los Sprints 1–7 constan como publicados mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los Sprints 8–14 están integrados y aceptados con las excepciones registradas en cada plan. La revisión incorpora la evidencia de #140 y mantiene diferenciadas las alertas de dependencias, los hallazgos de análisis estático y las verificaciones manuales pendientes. La auditoría npm del 26/11 se conserva como evidencia histórica, separada del recuento actual de alertas de Dependabot.

## 1. Proceso y escalas

La gestión sigue cuatro actividades: identificar el riesgo y su causa; analizar probabilidad y consecuencia; priorizarlo; y planificar acciones para evitarlo, detectar su evolución y responder si ocurre. Cada ficha distingue:

- **Reducción:** acciones preventivas o alternativas que disminuyen la posibilidad o el efecto.
- **Supervisión:** señales observables y documentos que permiten detectar cambios.
- **Gestión:** respuesta cuando el riesgo ocurre o deja de ser aceptable.

### 1.1. Probabilidad

| Nivel      | Valor | Interpretación en el registro                                      |
| ---------- | :---: | ------------------------------------------------------------------ |
| Frecuente  |   5   | La condición ya está presente o se repite bajo el estado actual.   |
| Probable   |   4   | Es esperable si no cambia la situación o dependencia identificada. |
| Ocasional  |   3   | Puede producirse ante cambios o circunstancias concretas.          |
| Remota     |   2   | Es poco probable con los controles actuales, aunque posible.       |
| Improbable |   1   | La posibilidad es muy baja dentro del alcance evaluado.            |

### 1.2. Consecuencia

| Nivel          | Valor | Consecuencia para el proyecto                                                             |
| -------------- | :---: | ----------------------------------------------------------------------------------------- |
| Catastrófica   |   5   | Impide entregar o mantener el producto o compromete gravemente a sus usuarios.            |
| Crítica        |   4   | Invalida una capacidad central, compromete datos sensibles o impide una operación segura. |
| Seria          |   3   | Reduce de forma notable la funcionalidad, la calidad o la confianza y requiere retrabajo. |
| Menor          |   2   | Afecta de forma localizada y dispone de una alternativa sencilla.                         |
| Insignificante |   1   | Tiene un efecto despreciable sobre el resultado.                                          |

### 1.3. Matriz SQAS-SEI y exposición

El nivel se obtiene cruzando consecuencia y probabilidad. La exposición, calculada como probabilidad × consecuencia, sirve para ordenar riesgos del mismo nivel; no sustituye la matriz.

| Consecuencia \ Probabilidad | Frecuente (5) | Probable (4) | Ocasional (3) | Remota (2) | Improbable (1) |
| --------------------------- | :-----------: | :----------: | :-----------: | :--------: | :------------: |
| Catastrófica (5)            |      IN       |      IN      |      IN       |     H      |       M        |
| Crítica (4)                 |      IN       |      IN      |       H       |     M      |       L        |
| Seria (3)                   |       H       |      H       |       M       |     L      |       T        |
| Menor (2)                   |       M       |      M       |       L       |     T      |       T        |
| Insignificante (1)          |       M       |      L       |       T       |     T      |       T        |

**IN** significa intolerable; **H**, alto; **M**, medio; **L**, bajo; **T**, tolerable. Los niveles IN y H requieren acciones explícitas de reducción, supervisión y respuesta. Los riesgos M se mantienen bajo seguimiento y se revaloran si cambia su contexto. Los riesgos L y T pueden aceptarse mientras no cambien las condiciones que sostienen esa valoración.

## 2. Registro priorizado

Las puntuaciones son una valoración cualitativa del estado documentado, no mediciones estadísticas. «Abierto» indica que la exposición o el límite sigue existiendo; no significa que ya haya ocurrido un incidente. Las aceptaciones descritas se limitan al alcance local que indican los Sprints y ADR.

| ID    | Riesgo                                                                                                                                        | Tipo                        |     Prob.     | Consecuencia | Nivel  | Exp. | Estado documentado                                                                                                                                                                                                                                                                                                                                                                                          |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | :-----------: | :----------: | :----: | :--: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RG-02 | No disponer de una ruta accesible respaldada por datos confirmados o inferir accesibilidad sin evidencia suficiente.                          | Técnico / datos             | Probable (4)  | Crítica (4)  | **IN** |  16  | HU-024 permanece abierta; el cliente aplica una respuesta segura y no afirma accesibilidad no verificada (`ADR-0017`, `ADR-0020`).                                                                                                                                                                                                                                                                          |
| RG-06 | Usar cuentas o reportes con datos reales antes de resolver operación, privacidad, retención, correo y moderación institucional.               | Operación / privacidad      | Probable (4)  | Crítica (4)  | **IN** |  16  | Los Sprints 6–14 se verifican con Supabase local e identidades sintéticas; no consta una instancia gestionada de producción, canal institucional de soporte (`HU-096.3/.4`) ni controles institucionales de operación.                                                                                                                                                                                      |
| RG-10 | Incorporar código, tests o documentación generados con asistencia de IA sin revisión, pruebas comprendidas ni dominio del equipo.             | Proceso / equipo            | Probable (4)  | Crítica (4)  | **IN** |  16  | El PO declaró el 18/12/2026 uso activo de IA generativa por los cinco integrantes en código y documentación sin atribución por archivo/línea (`docs/delivery/ai-usage.md`); requiere PRs acotadas y comprensión verificable.                                                                                                                                                                                |
| RG-05 | No detectar defectos específicos de plataforma por falta de validación nativa Android/iOS.                                                    | Técnico / verificación      | Frecuente (5) |  Seria (3)   | **H**  |  15  | Excepciones registradas en Sprints 1–12; en Sprints 13–14 CI compiló Android y arrancó iOS en simulador, pero siguen abiertos TalkBack/VoiceOver (`HU-095.4`), inspección nativa del mapa (`HU-100.2`) e instalación física app-sobre-app (`HU-098.4`).                                                                                                                                                     |
| RG-01 | Que la cobertura, el grafo peatonal o los lugares derivados de OpenStreetMap estén incompletos, cambien o no representen la situación actual. | Técnico / datos             | Probable (4)  |  Seria (3)   | **H**  |  12  | Las fuentes y fechas están trazadas y el catálogo persiste revisión a 365 días (`ADR-0020`); son datos comunitarios y no certifican apertura, conexión ni condiciones del campus.                                                                                                                                                                                                                           |
| RG-07 | Que una dependencia vulnerable sea explotable o siga sin corrección compatible.                                                               | Técnico / mantenimiento     | Ocasional (3) | Crítica (4)  | **H**  |  12  | Consulta de GitHub del 18/12/2026 sobre `main`: 7 alertas abiertas (2 críticas, 4 moderadas y 1 baja). Las PR #138/#139 proponen Vite 7.3.8 y la #141 agrupa otras actualizaciones; siguen abiertas y no se contabilizan como corrección integrada. El grupo #132 falla builds nativos. La auditoría `npm audit --omit=optional` del 26/11 y el recuento de 5 alertas del 16/12 son referencias históricas. |
| RG-11 | Acumular trabajo entre iteraciones y perder ritmo en futuras iteraciones por carga académica o falta de reparto claro.                        | Proyecto / planificación    | Probable (4)  |  Seria (3)   | **H**  |  12  | Ciclo Sprints 1–14 completado y aceptado (Sprint 14 con T8 parcial); la verificación nativa pendiente se trasladó al backlog y a RG-05. Valoración conservada para futuras iteraciones hasta revaloración explícita del PO.                                                                                                                                                                                 |
| RG-03 | Que las teselas raster estándar de OpenStreetMap no estén disponibles o no sean apropiadas para un piloto o uso público sostenido.            | Técnico / proveedor externo | Ocasional (3) |  Seria (3)   | **M**  |  9   | El uso actual se limita a navegación interactiva de bajo volumen; el proveedor futuro no está elegido.                                                                                                                                                                                                                                                                                                      |
| RG-04 | Que los horarios estáticos de EMT dejen de reflejar el servicio vigente.                                                                      | Técnico / datos externos    | Ocasional (3) |  Seria (3)   | **M**  |  9   | Sprint 11 (`ADR-0021`) incorporó importación GTFS en PostgreSQL, cuatro fechas separadas y avisos `outdated`/`unknown`; el snapshot local sigue en `25/11/2026` frente a la actualización EMT observada el `02/12/2026` y no ofrece tiempo real.                                                                                                                                                            |
| RG-12 | Desalineación entre código, contratos, documentación y Wiki tras refactorizaciones o cambios rápidos sin actualizar trazabilidad.             | Proceso / configuración     | Ocasional (3) |  Seria (3)   | **M**  |  9   | Reconciliado en PR #58–#63, RTF Grupo 6 y cierres #137/#142/#143; exige mantener `docs/` como fuente única en cada PR.                                                                                                                                                                                                                                                                                      |
| RG-13 | Romper contratos compartidos, reglas de tipado o CI al ampliar el monorepo y sus clientes.                                                    | Técnico / integración       | Ocasional (3) |  Seria (3)   | **M**  |  9   | CI cubre los cuatro workspaces, `build:verify`, `test:scripts`, `test:admin-web`, matriz Firefox/WebKit (`ADR-0024`) y `native-builds.yml` (`#140`, `Última revisión: 18/12/2026`). Riesgo residual en integraciones futuras.                                                                                                                                                                               |
| RG-09 | Exponer credenciales, tokens o datos personales en el repositorio, cliente, artefactos o registros.                                           | Seguridad / privacidad      |  Remota (2)   | Crítica (4)  | **M**  |  8   | Secret scanning, push protection y Dependabot security updates verificados el 26/11/2026 (`ADR-0006`); los patrones no asociados a proveedores están deshabilitados.                                                                                                                                                                                                                                        |
| RG-08 | Que la configuración efectiva de GitHub no coincida con los workflows y la política de CI versionados.                                        | Proyecto / configuración    |  Remota (2)   |  Seria (3)   | **L**  |  6   | Protección de `main`, tres checks requeridos, cero aprobaciones y auto-merge verificados el 12/12/2026 (`ADR-0006`); el job Firefox/WebKit y `native-builds.yml` (`ADR-0024`) no figuran como checks bloqueantes.                                                                                                                                                                                           |

### 2.1. Criterio de intervención

Las fichas de nivel **IN** y **H** reciben tratamiento prioritario porque afectan a la cobertura segura de rutas, a la futura operación con datos reales, al dominio real del código asistido por IA, a la validación de plataformas, a la fiabilidad de la cartografía, a la vulnerabilidad de dependencias (`RG-07`) y al ritmo de entrega en futuras iteraciones (`RG-11`). Los riesgos de nivel **M** y **L** también tienen medidas de reducción y respuesta en este plan; se revaloran cuando cambia una fuente de datos, se amplía el monorepo, se modifica la configuración remota de GitHub (`RG-08`) o se prepara un piloto o una versión pública. La priorización no asigna fechas ni supone que una propuesta de Sprint esté seleccionada.

## 3. Fichas RSGR

### RG-02 — Incertidumbre de accesibilidad en rutas y recursos

- **Valoración:** Probable (4) × Crítica (4) = **IN (16)**.
- **Evidencia:** los datos OSM no certifican rampas, ascensores, anchuras, entradas ni continuidad accesible. La historia [HU-024](../requirements/user-stories/03-routes-and-transit.md) sigue abierta; [ADR-0017](../adr/0017-accessibility-data-confidence.md) define los estados de certeza y [ADR-0020](../adr/0020-catalog-accessibility-health-and-account-governance.md) refuerza en base de datos la restricción `OSM_INSUFFICIENT_FOR_CONFIRMED` y la degradación automática a `unknown` a los 90 días.
- **Reducción:** conservar como desconocido todo atributo sin fuente confirmada; evitar presentar una ruta como accesible por el mero hecho de filtrar escaleras conocidas; mantener alternativa textual y explicar la falta de cobertura.
- **Supervisión:** revisar procedencia y estado de certeza de cada atributo; comprobar que el motor y la interfaz mantienen el comportamiento seguro descrito en HU-024 y ADR-0017.
- **Gestión:** deshabilitar la afirmación o ruta accesible afectada, mostrar que no hay información suficiente y mantener HU-024 abierta hasta disponer de evidencia verificable.

### RG-06 — Operación de cuentas e incidencias con datos reales

- **Valoración:** Probable (4) × Crítica (4) = **IN (16)**.
- **Evidencia:** la implementación de Sprints 6–14 usa Supabase local e identidades, incidencias, avisos, datos de catálogo, transporte y preferencias sintéticos en fixtures de prueba y semillas locales (`scripts/seed-local-incidents.mjs`). La documentación no declara una instancia remota gestionada, cuenta de servicio de producción, SMTP, canal institucional de soporte (`HU-096.3/.4`) ni política institucional de moderación y retención. Los [ADR-0014](../adr/0014-supabase-managed-platform.md), [ADR-0015](../adr/0015-supabase-auth-and-sessions.md), [ADR-0016](../adr/0016-private-incident-evidence-storage.md), [ADR-0018](../adr/0018-incident-visibility-and-moderation.md), [ADR-0019](../adr/0019-official-notices-lifecycle-and-routing-bounds.md), [ADR-0020](../adr/0020-catalog-accessibility-health-and-account-governance.md), [ADR-0021](../adr/0021-transit-management-and-gtfs-import.md), [ADR-0022](../adr/0022-personal-data-isolation-sync-and-deletion.md) y [ADR-0023](../adr/0023-in-app-notifications-and-local-presentation.md) describen los límites.
- **Reducción:** mantener las pruebas con datos sintéticos y la infraestructura local; antes de operar con datos reales, definir y verificar titularidad, configuración gestionada, correo, autorización, retención, eliminación, copias de seguridad, respuesta ante incidentes y moderación.
- **Supervisión:** comprobar la configuración de cada entorno y las políticas de acceso/retención antes de habilitar su uso; revisar que las evidencias continúan en almacenamiento privado y que la autorización se aplica en servidor.
- **Gestión:** no habilitar el flujo para reportes reales ni presentar el servicio como producción mientras falten esos controles; limitar el incremento al entorno local y a datos sintéticos.

### RG-01 — Calidad, cobertura y vigencia de los datos cartográficos

- **Valoración:** Probable (4) × Seria (3) = **H (12)**.
- **Evidencia:** el catálogo de lugares, la delimitación, el grafo peatonal y sus fechas se describen en [Fuentes de datos](../development/data-sources.md); [ADR-0020](../adr/0020-catalog-accessibility-health-and-account-governance.md) incorpora persistencia editorial del catálogo con umbral de revisión de 365 días. El polígono OSM es cobertura aproximada, no lindero oficial; los datos comunitarios pueden estar incompletos o cambiar.
- **Reducción:** preservar fuente, licencia, fecha y referencia de cada conjunto; usar importadores reproducibles; no inferir entradas, disponibilidad, horarios, apertura ni conectividad a partir de coordenadas o etiquetas.
- **Supervisión:** al actualizar los conjuntos, comparar versión y fecha con la fuente y revisar registros, cobertura y tramos que afectan rutas; inspeccionar avisos de fuente en cada Sprint que modifique datos.
- **Gestión:** retirar o marcar como desconocido el elemento afectado, comunicar la falta de cobertura y regenerar el conjunto desde una fuente revisada antes de volver a presentarlo como vigente.

### RG-05 — Validación nativa Android/iOS incompleta

- **Valoración:** Frecuente (5) × Seria (3) = **H (15)** (`Revisado el 18 de diciembre de 2026`).
- **Evidencia:** los planes de Sprints 1–12 registraron excepciones de validación nativa (iOS en Sprints 1–9 y Android/iOS en Sprints 10–12). En Sprint 13 ([ADR-0024](../adr/0024-reproducible-builds-browser-matrix-and-native-ci.md), PR `#117`) y Sprint 14 (`#140`), GitHub Actions compiló Android y iOS y verificó el arranque en simulador iOS. En web se registraron matriz, teclado y zoom real; siguen pendientes TalkBack/VoiceOver en dispositivos físicos (`HU-095.4`), la inspección nativa de mapa (`HU-100.2`) y la verificación física app-sobre-app (`HU-098.4`) antes de distribuir.
- **Reducción:** ejecutar `.github/workflows/native-builds.yml` ante cambios en `apps/mobile/**`, `packages/contracts/**` o configuración nativa y conservar resúmenes JSON sanitizados; completar recorridos manuales antes de declarar lista una publicación en tiendas.
- **Supervisión:** distinguir en cada resultado la exportación JS, la compilación/arranque automatizado en runner/simulador y la prueba manual interactiva en dispositivo físico.
- **Gestión:** declarar explícitamente el alcance cubierto por CI y mantener abiertos los recorridos interactivos con TalkBack/VoiceOver, la inspección nativa del mapa y la actualización física app-sobre-app hasta ejecutarlos. El Product Owner aceptó cerrar el Sprint 14 con excepción limitada; eso no permite afirmar que los criterios se cumplieron ni autoriza distribuir la aplicación.

### RG-03 — Disponibilidad y condiciones del proveedor de teselas

- **Valoración:** Ocasional (3) × Seria (3) = **M (9)**.
- **Evidencia:** [ADR-0007](../adr/0007-development-basemap-provider.md) limita el uso actual de las teselas estándar OSM a navegación interactiva de bajo volumen, con atribución, identificación y respeto a la caché. No se descargan ni precargan teselas; no hay modo offline. La elección para piloto/publicación sigue pendiente.
- **Reducción:** mantener bajo el volumen de consulta, conservar la atribución y no añadir precarga, descarga masiva ni almacenamiento offline con este proveedor.
- **Supervisión:** observar errores de carga y comprobar condiciones y capacidad del proveedor antes de ampliar tráfico o habilitar un piloto.
- **Gestión:** conservar la lista textual de lugares y comunicar el fallo del mapa; antes de ampliar el uso, seleccionar y documentar un proveedor apropiado mediante la decisión de arquitectura correspondiente.

### RG-04 — Vigencia de horarios estáticos de EMT

- **Valoración:** Ocasional (3) × Seria (3) = **M (9)**.
- **Evidencia:** el Sprint 11 ([ADR-0021](../adr/0021-transit-management-and-gtfs-import.md)) incorporó persistencia en PostgreSQL/PostGIS, importación atómica GTFS en administración, cuatro fechas separadas y señalización `outdated`/`unknown` en la interfaz (`HU-074`, `HU-075`), manteniendo `campus-transit.json` (`25/11/2026`) como respaldo `Modo A`. La comprobación del `02/12/2026` en [Fuentes de datos](../development/data-sources.md) observó una actualización posterior en EMT mientras el snapshot local continúa en `25/11/2026`. Los horarios son programados y no indican posición, retrasos ni llegadas en tiempo real.
- **Reducción:** mostrar la fecha de actualización y la fuente; no describir las salidas programadas como tiempo real; enlazar la fuente oficial para incidencias del servicio.
- **Supervisión:** comparar la fecha y el calendario del snapshot con los recursos publicados por EMT al renovar los datos y revisar cambios de líneas/paradas relevantes.
- **Gestión:** marcar o retirar horarios cuya vigencia no pueda confirmarse, informar de la fecha disponible y mantener el enlace a la fuente oficial.

### RG-07 — Vulnerabilidades o avisos en dependencias

- **Valoración:** Ocasional (3) × Crítica (4) = **H (12)**.
- **Evidencia:** la consulta de GitHub del 18 de diciembre de 2026 sobre `main` muestra 7 alertas abiertas de Dependabot: 2 críticas, 4 moderadas y 1 baja. Las dos alertas críticas corresponden a Vite vulnerable (declarado en `apps/admin/package.json` y elevado en raíz por _hoisting_ de npm workspaces en `package-lock.json`); las PR [#138](https://github.com/ddavid07/UniMovil/pull/138) y [#139](https://github.com/ddavid07/UniMovil/pull/139) proponen Vite `7.3.8` y aún no están integradas. La PR [#141](https://github.com/ddavid07/UniMovil/pull/141) agrupa otras 25 actualizaciones y también sigue abierta. La actualización de `cross-spawn` de `7.0.6` a `7.1.2` resolvió tres alertas críticas/altas anteriores. La actualización agrupada #132 no se incorpora porque fallan sus builds nativos. `npm audit --omit-optional` informó ocho moderadas el 26/11 y la consulta del 16/12 mostraba 5 alertas abiertas; ambos recuentos son históricos y no sustituyen al estado actual de GitHub.
- **Reducción:** mantener lockfile reproducible, revisar avisos y compatibilidad del SDK antes de actualizar y evitar ocultar alertas mediante cambios incompatibles.
- **Supervisión:** revisar los resultados de auditoría al tratar dependencias y antes de preparar una versión; registrar el resultado y la versión evaluada, distinguiendo hallazgos nuevos de los históricos. La auditoría actual no demuestra por sí sola compatibilidad de una actualización mayor ni ejecución de código vulnerable en producción.
- **Gestión:** tratar primero las alertas críticas y altas con actualizaciones compatibles, probarlas en una PR independiente y revalorar la aceptación antes de publicar una versión. Si la actualización agrupada no supera CI, separar los paquetes y corregir incompatibilidades sin integrar la PR fallida.

### RG-08 — Diferencia entre workflows locales y Settings de GitHub

- **Valoración:** Remota (2) × Seria (3) = **L (6)**.
- **Evidencia:** la inspección de solo lectura del 12 de diciembre de 2026 confirmó protección clásica de `main`, requisito de pull request, checks `Quality, platform bundles and web smoke test`, `Analyze TypeScript` y `Review dependency changes`, cero aprobaciones obligatorias, aplicación a administradores y bloqueo de force-push y borrado. Auto-merge está habilitado; merge commits y squash están permitidos y rebase está deshabilitado. No hay rulesets. Posteriormente, el 13 de diciembre de 2026 ([ADR-0024](../adr/0024-reproducible-builds-browser-matrix-and-native-ci.md), PR `#117`), se añadieron el job paralelo `Browser matrix smoke test (Firefox & WebKit)` en `ci.yml` y el workflow `.github/workflows/native-builds.yml`, ninguno de los cuales figuraba como check bloqueante en la inspección del 12/12/2026.
- **Reducción:** mantener la política en ADR-0006 y no introducir aprobaciones humanas obligatorias.
- **Supervisión:** contrastar la configuración efectiva de GitHub con ADR-0006 y los workflows cuando cambien las reglas o antes de depender de un nuevo check.
- **Gestión:** documentar y corregir cualquier discrepancia comprobada con la persona que tenga permisos de mantenimiento; no declarar activo un control basándose solo en un archivo YAML.

### RG-09 — Exposición de secretos o datos personales

- **Valoración:** Remota (2) × Crítica (4) = **M (8)**.
- **Evidencia:** el repositorio es público; `.gitignore` excluye variables locales, claves y certificados, con una plantilla `.env.example` permitida. En GitHub están habilitados secret scanning, push protection y Dependabot security updates (verificados el 26/11/2026 según [ADR-0006](../adr/0006-github-governance-and-ci.md)); la detección de patrones de secretos no asociados a proveedores está deshabilitada. [ADR-0014](../adr/0014-supabase-managed-platform.md), [ADR-0015](../adr/0015-supabase-auth-and-sessions.md), [ADR-0016](../adr/0016-private-incident-evidence-storage.md), [ADR-0022](../adr/0022-personal-data-isolation-sync-and-deletion.md), [ADR-0023](../adr/0023-in-app-notifications-and-local-presentation.md) y [ADR-0024](../adr/0024-reproducible-builds-browser-matrix-and-native-ci.md) restringen claves administrativas, evidencias y tokens al servidor y comprueban ausencia de secretos en artefactos.
- **Reducción:** mantener secretos fuera de Git, paquetes cliente, workflows, fixtures y logs; usar configuración local ignorada y secretos del entorno de ejecución cuando se configuren servicios.
- **Supervisión:** revisar diffs y artefactos antes de integrarlos, comprobar el contenido de las plantillas de entorno y verificar los controles de GitHub cuando cambien.
- **Gestión:** revocar y rotar de inmediato cualquier credencial expuesta, retirar el secreto del servicio y del historial conforme al procedimiento aplicable, evaluar el acceso a datos y registrar la respuesta sin volver a copiar el valor comprometido.

### RG-10 — Dependencia de código o textos generados con IA sin comprensión del equipo

- **Valoración:** Probable (4) × Crítica (4) = **IN (16)**.
- **Evidencia:** el Product Owner comunicó el 18/12/2026 que los cinco integrantes usaron activamente IA generativa tanto para código como para gestión documental. El historial identifica ChatGPT/Codex en la colaboración con el PO y commits del GitHub Copilot coding agent; no se conservan herramientas, modelos, prompts ni procedencia de código por integrante o archivo. El tamaño del monorepo y esta falta de trazabilidad hacen necesario comprobar comprensión y comportamiento, no asumirlos por la presencia de CI.
- **Reducción:** trabajar en cortes y Pull Requests pequeños por historia o bloque documental, exigir lectura del diff antes de hacer commit, validar en local `format:check`, `lint`, `typecheck`, `test:ci`, `api:test`, `admin:test`, `admin:build`, `test:scripts`, `build:verify`, `test:web` y `test:admin-web`, y acompañar cada cambio funcional con pruebas comprensibles por su autor.
- **Supervisión:** revisar en cada PR que los contratos, casos negativos y documentos afectados coinciden con la arquitectura real; comprobar antes de cada Revisión Técnica Formal que cada miembro puede explicar la lógica de los módulos que presenta. Registrar prompts representativos y límites de atribución en la [memoria de uso de IA](../delivery/ai-usage.md), sin atribuir líneas a una persona o modelo sin evidencia.
- **Gestión:** si se detecta código opaco o documentación no contrastada con la ejecución real, detener nuevas ampliaciones sobre ese bloque, simplificarlo o rehacerlo en cortes revisados y corregir cualquier afirmación no comprobada.

### RG-11 — Pérdida de ritmo semanal y acumulación de trabajo en futuras iteraciones (ciclo Sprints 8–14 completado)

- **Valoración histórica y vigente:** Probable (4) × Seria (3) = **H (12)** (`Última revisión: 18 de diciembre de 2026`).
- **Evidencia:** los Sprints 1–14 constan aceptados en el [índice de iteraciones](../iterations/README.md). Sprint 14 se aceptó con T8 parcial; la verificación nativa que permanece abierta se trasladó al Product Backlog y está tratada en RG-05.
- **Riesgo residual:** en futuras iteraciones podría volver a acumularse integración, verificación de plataforma y actualización documental si los cortes no se cierran y registran junto con el código. El ciclo de Sprints 8–14 está aceptado; los criterios nativos abiertos del Sprint 14 tienen seguimiento específico en RG-05 y el Product Backlog.
- **Señal de revisión obligatoria:** cualquier PR que permanezca abierta más de 5 días sin avance verificable, un cierre de Sprint sin sincronizar documentación/retrospectiva o el aplazamiento de más de una historia planificada.
- **Reducción:** dividir cada Sprint en cortes verticales independientes (contratos y esquema, API con pruebas, interfaz, cierre documental), asignar responsables por historia al planificar cada iteración y priorizar funcionalidades mínimas demostrables antes que abarcar un Sprint completo en bloque.
- **Supervisión:** revisar semanalmente el avance real en GitHub (ramas activas, PRs abiertas, estado de CI y tablero de backlog) y hacer visibles los bloqueos en coordinación con el Scrum Master.
- **Gestión:** si baja la capacidad del equipo por exámenes o bloqueos técnicos, recortar el Sprint Backlog al objetivo esencial acordado con el Product Owner y documentar honestamente el trabajo aplazado en el plan del Sprint y en el backlog.

### RG-12 — Desfase entre código, contratos, documentación y Wiki

- **Valoración:** Ocasional (3) × Seria (3) = **M (9)**.
- **Evidencia:** tras la reconstrucción del baseline (`PR #50`) fueron necesarias varias iteraciones documentales (`PR #58`–`#63`), correcciones de la RTF del Grupo 6 (`#91`) y cierres posteriores (`#137`, `#142`, `#143`) para alinear la Wiki, numerar criterios `HU-XXX.n`, añadir evaluación INVEST y mantener actualizada la matriz de trazabilidad. El repositorio distingue la documentación principal en `docs/` de la Wiki como capa de navegación.
- **Reducción:** mantener `docs/` como única fuente de verdad (sin duplicar tablas completas en la Wiki), usar el checklist de [CONTRIBUTING.md](../../CONTRIBUTING.md) para actualizar historias, backlog, trazabilidad y planes en la misma PR de código y separar claramente planes futuros de incrementos cerrados.
- **Supervisión:** comprobar en cada cierre de Sprint que `product-backlog.md`, `docs/validation/traceability.md`, `docs/iterations/` y la Wiki reflejan exactamente los archivos, scripts y pruebas presentes en `main`.
- **Gestión:** cuando se detecte una discrepancia o enlace desactualizado, abrir una PR documental acotada antes de continuar añadiendo nuevas historias encima.

### RG-13 — Integración del monorepo y CI entre los workspaces

- **Valoración histórica y vigente:** Ocasional (3) × Seria (3) = **M (9)** (`Última revisión: 18 de diciembre de 2026`).
- **Evidencia:** el monorepo integra `apps/admin` (React/Vite), `apps/api`, `apps/mobile` y `packages/contracts`; Sprints 11–14 ampliaron contratos, controladores, migraciones, scripts y pruebas visuales (`design-tokens-audit.test.ts`, `test:scripts`, `test:admin-web`, `ADR-0024` y `.github/workflows/native-builds.yml`). La CI del incremento de código `#140` (`dce6df8`) pasó formato, ESLint, `typecheck` de los cuatro workspaces, `test:ci`, `api:test`, `admin:test`, `admin:build`, `test:scripts`, `build:verify`, Supabase local, `test:web`, `test:admin-web`, matriz Firefox/WebKit y builds nativos Android/simulador iOS.
- **Riesgo residual:** pueden aparecer regresiones en contratos compartidos, políticas RLS, migraciones, reglas de tipado/`lint`, compilación de los clientes o compatibilidad Expo al integrar cambios cruzados.
- **Señal de revisión obligatoria:** cualquier fallo en `typecheck`, `lint`, `test:scripts`, `admin:test`, `admin:build`, `build:verify`, `test:web`, `test:admin-web` o compatibilidad con `Modo A` tras modificar `packages/contracts`, `eslint.config.mjs`, `tsconfig.base.json` o `apps/admin`.
- **Reducción:** mantener cada ampliación de contratos y clientes (`packages/contracts`, `apps/api`, `apps/admin` y `apps/mobile`) en PRs acotadas con tipado compartido y compatibilidad hacia atrás frente al modo sin conexión (`Modo A`).
- **Supervisión:** ejecutar en local la cadena completa (`format:check`, `lint`, `typecheck`, `test:ci`, `api:test`, `admin:test`, `admin:build`, `test:scripts`, `build:verify`, exportaciones, `test:web` y `test:admin-web`) cada vez que cambie la configuración raíz o un contrato compartido.
- **Gestión:** si un cambio transversal rompe el pipeline CI (como ocurre también ante actualizaciones externas detectadas por `check:expo`), aislar la corrección en una rama `build/` o `fix/` específica antes de reanudar nuevas funcionalidades.

## 4. Seguimiento y revisión

- Los **Developers** mantienen las señales y acciones técnicas junto al código, los datos y el Sprint afectado.
- El **Product Owner** considera el efecto del riesgo al ordenar y refinar el Product Backlog.
- El **Scrum Master** facilita que riesgos e impedimentos sean visibles y que el equipo revise su tratamiento; no se le atribuye la ejecución de controles técnicos.
- La valoración se revisa al preparar o cerrar un Sprint y cuando cambie una fuente, dependencia, decisión, plataforma o condición de operación.
- Un riesgo ocurrido se registra con evidencia, fecha, efecto y respuesta en el documento del incremento que lo produjo. Este plan resume el estado transversal y no sustituye esa evidencia.
- La aceptación de un riesgo queda limitada al alcance y entorno que la documentación identifica. Una aceptación para pruebas locales con datos sintéticos no autoriza uso de producción o datos reales.

## 5. Referencias

- [Product Backlog](../backlog/product-backlog.md)
- [Matriz de trazabilidad](../validation/traceability.md)
- [Planes y resultados de Sprints](../iterations/README.md)
- [Metodología de trabajo](../methodology/README.md)
- [ADRs](../adr/README.md)
- [Fuentes de datos y atribuciones](../development/data-sources.md)
- [Fundamentos del producto](../requirements/product-foundations.md)
- [Tema 5 — Análisis y Gestión del Riesgo](../assets/course-materials/lecture-notes/topic-05-risk-management.pdf)
- [Tema 7 — Gestión del riesgo y plan RSGR](../assets/course-materials/lecture-notes/topic-07-4-risk-management.pdf)
