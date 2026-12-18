# Sprint 13 — resiliencia, accesibilidad web y móvil y preparación de versión

- **Estado:** Aceptado por el Product Owner el 16/12/2026; cierre integrado en `main` mediante la PR [#134](https://github.com/ddavid07/UniMovil/pull/134) (`513a1e4`) con los checks requeridos en verde. La inspección toma como base el incremento integrado hasta `b70d2e5` y considera las correcciones y evidencias de la PR; los criterios sin evidencia suficiente siguen abiertos en el Product Backlog.

## Sprint Goal y valor

### Sprint Goal

La versión integrada en navegador, Android e iOS comunica fallos y limitaciones con claridad, ofrece ayuda accesible y una lista de cambios, y puede validarse de forma repetible con evidencia de calidad, seguridad y compatibilidad.

## Sprint Backlog

### Historias candidatas

| ID     | Historia                                                                                                    | Resultado esperado                                                                              |
| ------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| HU-094 | [Gestionar errores y falta de conexión](../../requirements/user-stories/08-security-privacy-and-quality.md) | Diferenciar causas, conservar entradas y permitir acciones seguras/reintento.                   |
| HU-095 | [Utilizar una interfaz accesible](../../requirements/user-stories/08-security-privacy-and-quality.md)       | Controles nombrados, contraste, ampliación de texto, lector de pantalla y alternativas al mapa. |
| HU-096 | [Consultar ayuda y soporte](../../requirements/user-stories/08-security-privacy-and-quality.md)             | Ayuda coherente con funciones reales, canal aprobado y versión instalada.                       |
| HU-098 | [Consultar los cambios de una versión](../../requirements/user-stories/08-security-privacy-and-quality.md)  | Versión y notas fieles al artefacto, sin pérdida de datos en actualización.                     |

Este Sprint completa criterios transversales acumulados y prepara una versión candidata; no autoriza despliegue público, envío a tiendas ni política de soporte que no haya sido acordada.

## Aportación de Product Owner al refinamiento inicial

El Product Owner ha aclarado los criterios de aceptación y reglas de producto de las cuatro historias candidatas, registradas en el [catálogo de historias](../../requirements/user-stories/08-security-privacy-and-quality.md):

- **HU-094:** separar estados de error y estados vacíos, mensajes accionables, reintentos seguros, protección frente a envíos duplicados y conservación del formulario activo. No se promete uso offline del mapa base.
- **HU-095:** tomar WCAG 2.2 AA como referencia de aceptación web, concretar contraste, ampliación, reflow, teclado y tecnologías de asistencia; exigir alternativas textuales al mapa y comprobaciones manuales en móvil y web.
- **HU-096:** concretar el contenido mínimo de la ayuda y sus límites actuales. No hay un canal de soporte aprobado en la documentación; la publicación de contacto y la aceptación de los criterios de comunicación dependen de que exista un destino y una responsabilidad autorizados. Si no se aprueba un canal, puede entregarse la FAQ y mostrarse la versión, pero HU-096.3/.4 quedan pendientes y la historia no se cierra.
- **HU-098:** incluir las notas con el artefacto, derivar la versión de sus metadatos, limitar las notas a cambios integrados y comprobados y verificar la conservación de datos tras actualizar.

Este refinamiento preparó las historias para su selección por los Developers. No registra una reunión ni sustituye la autoorganización de los Developers.

## Alcance, decisiones y dependencias

### Condiciones de entrada

- Los flujos seleccionados de mapa, búsqueda, rutas, cuentas, incidencias, avisos y administración deben estar integrados en una línea de producto reproducible. Los defectos críticos impiden declarar lista la versión y vuelven al backlog.
- Los workflows de CI ejecutan format, lint, typecheck, pruebas, contratos, builds y controles de seguridad relevantes para todos los workspaces.
- La matriz de navegadores/ventanas fijada en el ADR del Sprint 3 está disponible en CI o en una ruta manual reproducible; los flujos públicos principales y estados adaptables se prueban en ella.
- La excepción de validación iOS de Sprints anteriores no se extiende. Si el equipo no tiene macOS/Xcode local, configurar runner macOS con simulador o dispositivo y comprobarlo antes de depender de ese control.
- El catálogo de datos, los proveedores externos, la privacidad y los límites de uso están documentados; no debe haber credenciales reales en Git.

### Alcance y límites

- Unificar estados de carga, error, vacío, falta de red, permisos insuficientes, fuente caducada y reintento con acciones útiles.
- Identificar datos disponibles offline y lo que requiere conexión. Respetar la política de teselas de ADR-0007: no precargar ni descargar mosaicos OSM; la experiencia offline no promete el mapa base.
- Revisar navegación, lector de pantalla, foco, etiquetas, contraste, tamaño de texto y alternativas textuales en móvil y administración; corregir defectos encontrados.
- Revisar diseño adaptable de la experiencia pública web, teclado, foco visible, zoom, lector de pantalla y mapa/lista alternativa en las ventanas y navegadores soportados.
- Añadir ayuda y contacto únicamente cuando exista un canal responsable; no inventar tiempos de respuesta ni soporte operativo.
- Generar notas de versión desde cambios confirmados y comprobar actualización/migración sin pérdida de preferencias, favoritos o incidencias.
- Completar comprobaciones de seguridad y accesibilidad acordadas; incidentes críticos, vulnerabilidades severas o fallos de datos bloquean la aceptación hasta resolverse o tener una decisión válida de riesgo.

## Responsabilidades por rol

| Rol           | Responsabilidades en el Sprint                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Product Owner | Validar el comportamiento integrado y el contenido de ayuda/notas de versión.                  |
| Scrum Master  | Facilitar inspección de riesgos, impedimentos y mejora del flujo.                              |
| Developers    | Resolver fallos funcionales y de experiencia con incrementos pequeños y pruebas de regresión.  |
| Developers    | Comprobar amenazas, permisos, controles accesibles y datos personales.                         |
| Developers    | Mantener build web, builds reproducibles, workflows y evidencia para navegador, Android e iOS. |
| Developers    | Alinear guías, historias, ADR, riesgos y release notes con el estado real.                     |

## Plan inicial y seguimiento

### Responsabilidades y tareas

| ID  | Actividad y entregable                                                                                                                                                                                     | Depende de             | Área funcional        | Estado del corte actual                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Consolidar defectos, criterios de aceptación y matriz de dispositivos/tecnologías de asistencia para los flujos del objetivo; criterios de HU-094/095 refinados por PO.                                    | Incrementos anteriores | PO + Developers       | Completada: refinamiento PO registrado (`#112`) y matriz/decisiones fijadas en [ADR-0024](../../adr/0024-reproducible-builds-browser-matrix-and-native-ci.md).                                                                                                                                                                                                                                                    |
| T2  | Revisar estados de error en móvil/web/API/admin; estandarizar códigos y mensajes sin exponer stack traces o datos sensibles.                                                                               | T1                     | API + experiencia     | Completada en PR `#115`: esquema `ApiErrorCategory`, filtro global HTTP sin trazas y clasificador común con `StateBanner`.                                                                                                                                                                                                                                                                                        |
| T3  | Revisar operación sin red y caché permitida; conservar formularios solo con consentimiento y permitir reintentos idempotentes.                                                                             | T2, ADR-0007           | Dominio + privacidad  | Completada en PR `#115`: respaldo `Modo A` conforme a `ADR-0007` (sin teselas offline), confirmación al descartar borradores y reintento con `Idempotency-Key`.                                                                                                                                                                                                                                                   |
| T4  | Ejecutar revisión de accesibilidad manual y automática en web, móvil y administración: controles, formularios, mapa, rutas, tablas y mensajes dinámicos.                                                   | T1                     | Accesibilidad/calidad | Automatización completada en PR `#116`; la navegación web por teclado y el zoom al `200 %` se verificaron en la [evidencia de Sprint 14](../sprint-14/verification.md) tras #133. TalkBack/VoiceOver en dispositivos sigue pendiente y se acepta como excepción de cierre.                                                                                                                                        |
| T5  | Corregir los defectos priorizados por impacto; añadir regresiones automatizadas para cada criterio corregido.                                                                                              | T2–T4                  | Developers            | Completada en PR `#116`: contraste WCAG 2.2 AA en tokens, anuncios dinámicos, encabezados de tabla/`skip-link` en `apps/admin`, tooltips bajo puntero y mejoras en rutas/paradas.                                                                                                                                                                                                                                 |
| T6  | Preparar ayuda, canal de contacto solo si tiene destino y responsable aprobados, versión y notas ligadas a un artefacto identificable para web y móvil; contenido y reglas de HU-096/098 refinados por PO. | T1                     | Producto + clientes   | Completada en el alcance sin canal externo: ruta `/help` (`HelpScreen.tsx`) y módulo `shared/version-info/index.ts` con FAQ `es`/`en`, versión derivada de `app.json`, aviso de compilación candidata y notas empaquetadas. `HU-096.3/.4` quedan abiertos hasta aprobar un canal responsable.                                                                                                                     |
| T7  | Completar pruebas unitarias, componentes, integración API/DB, E2E móvil, web y admin, seguridad de roles, migración y regresión.                                                                           | T5, T6                 | Calidad               | Completada en pruebas automatizadas: `release.test.ts`, `HelpScreen.test.tsx`, `upgrade-migration.spec.ts`, ampliación de `test-local-supabase.mjs` (`HU-098.4`) y recorrido de `/help` en `test-web.mjs`.                                                                                                                                                                                                        |
| T8  | Ejecutar build web reproducible y builds nativos limpios Android/iOS; usar CI macOS/simulador si no hay entorno local; guardar evidencia sin secretos.                                                     | T7                     | Integración           | Checks requeridos y builds limpios pasan en #117 y #133; matriz web completa y recorrido manual web con teclado/zoom documentados. No se hicieron recorridos nativos interactivos ni instalación física sobre versión previa; ambos se mantienen como límites explícitos.                                                                                                                                         |
| T9  | Revisar licencias/procedencia, SBOM/dependencias según controles adoptados, variables de entorno y guía de reproducción; actualizar docs y release notes.                                                  | T7, T8                 | Calidad/documentación | Completada en el alcance revisado: licencias (`Apache-2.0`, `ODbL 1.0`, `ODC-By`, marca UCM), `.env.example` sin secretos, controles `dependency-review` y [notas `0.1.0`](../../development/release-notes.md). La PR `#134` (`513a1e4`) corrigió la aserción de URL de `test-web.mjs` y actualizó `cross-spawn` a `7.1.2` para remediar tres alertas críticas/altas; las alertas restantes continúan en `RG-07`. |
| T10 | Inspeccionar criterios de la versión; registrar defectos abiertos, decisiones de riesgo aprobadas y elementos excluidos.                                                                                   | T9                     | Scrum Team            | Aceptada por el Product Owner el 16/12/2026 y cerrada en `main` mediante PR `#134` (`513a1e4`) con checks requeridos en verde; las excepciones y el trabajo pendiente quedan registrados en esta sección y en el backlog.                                                                                                                                                                                         |

### Archivos y sistemas previstos

Aplicaciones `apps/mobile/`, cliente público web definido en ADR-0010 y su ADR técnico, `apps/api/`, `apps/admin/`, `packages/`, `.github/workflows/`, `.maestro/`, scripts de CI/E2E y documentación de desarrollo, seguridad, datos, historias, backlog y release. No cambiar Settings del remoto sin solicitud y comprobación independiente.

## Riesgos y respuestas

| Riesgo                                            | Probabilidad / impacto | Mitigación, señal y respuesta                                                                                                                                                                   | Seguimiento   |
| ------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| No hay dispositivo para validación nativa manual  | Media / Alta           | CI acredita builds y arranque de simulador; realizar TalkBack/VoiceOver y actualización física antes de distribución. El PO acepta que estas verificaciones queden fuera del cierre del Sprint. | Integración   |
| Accesibilidad se reduce a comprobación automática | Media / Alta           | Se añadió recorrido web manual con teclado y zoom; mantener pendientes TalkBack/VoiceOver en dispositivos y no afirmar conformidad integral sin esa evidencia.                                  | Calidad       |
| Caché offline muestra contenido vencido           | Media / Alta           | Etiquetar fecha/estado y expirar según política; no almacenar teselas si ADR-0007 lo prohíbe.                                                                                                   | Datos + móvil |
| Notas describen funcionalidad no incluida         | Baja / Media           | Generar a partir de cambios integrados y enlazar versión/artefacto; retirar afirmaciones no verificables.                                                                                       | Producto      |
| Flujos integrados no comparten errores/contratos  | Media / Alta           | Pruebas E2E y contract tests; resolver incompatibilidades antes de declarar versión candidata.                                                                                                  | API + QA      |

## Verificación, documentación y Definition of Done

### Pruebas, documentación y Definition of Done

La evidencia cubre pruebas de regresión, contratos API, E2E representativos, accesibilidad automática, matriz de navegador, recorrido manual web por teclado/zoom, validación sin red, migración sobre una base de datos poblada y builds nativos. No acredita TalkBack/VoiceOver ni la actualización física de una instalación previa; estas limitaciones se aceptan para cerrar el Sprint y siguen visibles en los criterios pendientes y riesgos.

La evidencia de automatización, documentación, build web y builds nativos está registrada. El Product Owner acepta cerrar la iteración con excepciones, pero **no se declara cumplida la Definition of Done para las historias con criterios pendientes**: `HU-095.4` en móvil, `HU-096.3/.4` y la comprobación física de `HU-098.4` permanecen abiertas. Una exportación JS no sustituye un build o prueba nativa, y la aceptación del Sprint no convierte una prueba pendiente en evidencia.

La Definition of Done de la versión incluye además build/CI web y evidencia en la matriz de navegadores acordada, con navegación por teclado, diseño adaptable y alternativa textual comprobados. HU-028 (tiempo real) y HU-078/079 (estadísticas/exportación) no forman parte de esta versión mientras no se resuelvan sus fuentes, finalidad y políticas. Esta planificación no autoriza piloto, hosting o publicación: aún requieren proveedor cartográfico compatible, titularidad de cuentas, condiciones de uso, responsables y aprobaciones externas documentadas.

## Incremento aceptado y seguimiento residual (`T9`–`T10`)

- **Incremento entregado para revisión:** manejo normalizado de errores, estados vacíos, vigencia y formularios con reintento seguro (`HU-094`, `#115`); mejoras y regresiones automatizadas de accesibilidad WCAG 2.2 AA, teclado, reflow `320 px` y alternativas textuales en móvil, web y `apps/admin` (`HU-095`, `#116`); verificación determinista de builds, matriz multi-navegador (Chromium, Firefox y WebKit) y workflow nativo Android APK + simulador iOS en CI (`ADR-0024`, `#117`); pantalla `/help` con FAQ bilingües (`es`/`en`), versión derivada de `apps/mobile/app.json`, aviso de compilación candidata y notas de versión empaquetadas con comprobación de migración sin pérdida de datos (`HU-096`, `HU-098`, [notas de versión `0.1.0`](../../development/release-notes.md)).
- **Criterios y validaciones que permanecen abiertos y vuelven al Product Backlog:**
  - **`HU-096.3` y `HU-096.4`:** abiertos porque no existe un canal institucional de soporte ni acuerdo operativo aprobados. La interfaz informa explícitamente de esta ausencia sin publicar correos personales ni enlaces a GitHub, y conserva validada la redacción sin credenciales para cuando se autorice un destino.
  - **Recorridos nativos interactivos (`HU-095`, `T8`):** faltan TalkBack en Android y VoiceOver en iOS. La evidencia de teclado y zoom real del navegador está en [verificación de Sprint 14](../sprint-14/verification.md); no acredita tecnologías de asistencia nativas ni Safari real.
  - **Actualización física (`HU-098.4`):** la migración automatizada sobre una base de datos poblada conserva favoritos, preferencias, rutas e incidencias; no se ha probado instalar una nueva versión de la app sobre una instalación física anterior. Queda como comprobación previa a distribución.
  - **Marcador de la parada de Isaac Peral a `320 px`:** `#133` corrigió el desplazamiento del mapa al recibir foco y la PR `#134` (`513a1e4`) añadió la regresión que pulsa directamente el marcador de Isaac Peral en el recorrido web por ventanas y navegadores, integrada en `main` con los checks requeridos en verde.
- **Exclusiones confirmadas y riesgos vigentes:** `HU-024` continúa abierta sin atributos de campo confirmados; `HU-028`, `HU-078` y `HU-079` quedan excluidas; las alertas de Dependabot en `main` siguen gestionadas bajo `RG-07` y la operación con datos reales bajo `RG-06`.
- **Criterios aceptados por evidencia:** `HU-094`; `HU-096.1/.2/.5`; `HU-098.1–.3`; y los criterios web comprobados del alcance `HU-095`.
- **Criterios que no se declaran terminados:** `HU-096.3/.4` por falta de un canal institucional autorizado; `HU-095.4` en móvil hasta completar TalkBack/VoiceOver; y la comprobación física de `HU-098.4` previa a distribución. Los criterios quedan abiertos y trazados, no se marcan como satisfechos por la aceptación del Sprint.

## Inspección y aceptación del Product Owner

El 16/12/2026, Daniel David (`@ddavid07`), Product Owner, inspeccionó el incremento integrado en `main` hasta `b70d2e5`, las correcciones de la PR `#134` y la evidencia disponible, y aceptó el objetivo y el cierre de Sprint 13 con las excepciones indicadas. El cierre quedó integrado en `main` mediante la PR `#134` (`513a1e4`) tras pasar sus checks requeridos; no convierte en terminados los criterios que carecen de evidencia suficiente ni autoriza despliegue o distribución.

Los checks requeridos de `#133` y `#134` (`513a1e4`) pasaron: calidad y smoke web (incluida la regresión que pulsa directamente el marcador de Isaac Peral en ventanas estrechas), matriz Firefox/WebKit, análisis TypeScript, revisión de dependencias (con la actualización de `cross-spawn` a `7.1.2`) y builds nativos limpios Android/iOS. La evidencia web incluye teclado y zoom al `200 %`; no se ejecutaron comprobaciones nativas con lector de pantalla ni instalación física app-sobre-app.

No consta en `docs/meetings/` un acta de Sprint Review o retrospectiva celebrada para este cierre. Esta decisión de aceptación no se presenta como una reunión ni genera un acta ficticia.
