# Memoria de entrega final — UniMovil 0.1.0

| Dato           | Valor                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------- |
| Asignatura     | Ingeniería del Software I · Curso 2026–2027                                              |
| Equipo         | UniMovil · Campus de Moncloa, Universidad Complutense de Madrid                          |
| Product Owner  | Daniel David (`@ddavid07`)                                                               |
| Fecha de corte | 18/12/2026                                                                               |
| Release        | [`v0.1.0`](https://github.com/ddavid07/UniMovil/releases/tag/v0.1.0) · entrega académica |
| Repositorio    | [github.com/ddavid07/UniMovil](https://github.com/ddavid07/UniMovil)                     |

## Resumen

UniMovil es un producto para que estudiantes y visitantes se orienten y planifiquen desplazamientos por el Campus de Moncloa. La entrega reúne una aplicación móvil Android/iOS, un cliente web público, una API y una aplicación administrativa separada. El producto cubre mapa y búsqueda, rutas peatonales, horarios estáticos de transporte, información de accesibilidad con procedencia explícita, cuentas y datos privados, incidencias, avisos oficiales y herramientas administrativas.

La evolución documentada abarca desde la línea base inicial del 29/09/2026 hasta el cierre del Sprint 14 el 18/12/2026. El repositorio conserva el historial de commits y PR anteriores a la reconstrucción de noviembre. La release es un snapshot de código y memoria para la entrega académica; **no** es una publicación en tiendas ni una autorización para operar con datos reales.

Las historias completas, sus criterios y su estado se mantienen en el [catálogo de historias](../requirements/user-stories/README.md) y el [Product Backlog](../backlog/product-backlog.md). Los 14 planes y cierres están en el [índice de Sprints](../iterations/README.md). Esta memoria explica el contexto y enlaza las evidencias fuente para evitar duplicar esos artefactos.

## 1. Producto, alcance y arquitectura

### 1.1. Problema y personas usuarias

El campus tiene edificios, accesos, servicios, transporte y condiciones de movilidad que pueden resultar difíciles de localizar. El flujo público prioritario permite consultar el mapa y buscar lugares sin registro ni permiso de ubicación. La posición del dispositivo es opcional, puntual y requiere una acción expresa. Una lista textual acompaña al mapa para que la información importante no dependa únicamente de la cartografía.

La solución separa tres superficies: cliente público móvil/web, API de datos y aplicación administrativa. Las capacidades privadas o de gestión no condicionan la consulta básica del mapa.

### 1.2. Funcionalidad incluida

El producto integrado incluye mapa del campus con atribución, búsqueda y filtros; rutas peatonales sobre datos cartográficos locales; horarios programados a partir de GTFS de EMT Madrid; una vista web adaptable; recursos de accesibilidad con fuente y nivel de certeza; cuentas, favoritos y preferencias privadas; comunicación y seguimiento de incidencias; avisos oficiales y su impacto en rutas; y gestión administrativa de catálogo, incidencias, avisos, accesibilidad, transporte y auditoría.

Las limitaciones siguen siendo explícitas: los horarios no son llegadas en tiempo real; no hay una ruta ciclista validada; los datos de OpenStreetMap no certifican accesibilidad, apertura ni vigencia de un lugar; y algunos criterios de accesibilidad nativa permanecen pendientes. El detalle está en las [fuentes de datos](../development/data-sources.md), las [historias](../requirements/user-stories/README.md) y el [backlog](../backlog/product-backlog.md).

### 1.3. Arquitectura y herramientas

| Área                | Tecnología y propósito                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Aplicación móvil    | React Native, Expo, Expo Router, TypeScript estricto y MapLibre nativo.                                    |
| Cliente web público | React Native Web y Leaflet/React Leaflet para navegación y mapa interactivo en navegador.                  |
| Administración      | React y Vite en `apps/admin`, separada del cliente público.                                                |
| API                 | NestJS con REST/OpenAPI.                                                                                   |
| Datos y cuentas     | PostgreSQL/PostGIS, Drizzle y Supabase Auth/Storage; el entorno comprobado es local, con datos sintéticos. |
| Monorepo            | npm workspaces; `packages/contracts` comparte contratos tipados.                                           |
| Calidad             | ESLint, Prettier, Jest, `tsx --test`, React Native Testing Library, Playwright y GitHub Actions.           |

Las decisiones vigentes y sus alternativas están en los [ADRs](../adr/README.md). La guía de instalación, comandos, variables y restricciones se encuentra en [desarrollo local](../development/README.md).

## 2. Evolución del proyecto

| Fecha            | Hito verificable                                                                                                                                                  | Evidencia                                                                                                                                                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29/09/2026       | Inicio del repositorio y línea base de requisitos: 68 historias en ocho áreas.                                                                                    | [`3c68197`](https://github.com/ddavid07/UniMovil/commit/3c681975fc50ac4438d5479856ae2c4a54de2a3c)                                                                                                                                                                           |
| 01/10/2026       | Se incorporaron fundamentos del repositorio, seguridad, automatización y organización de contribuciones.                                                          | Historial de commits del repositorio; PR iniciales de configuración.                                                                                                                                                                                                        |
| 20/10/2026       | Se separó la documentación académica del repositorio de aplicación; el código siguió evolucionando.                                                               | [PR #22](https://github.com/ddavid07/UniMovil/pull/22), que traslada documentación; PR #23 para el explorador del campus.                                                                                                                                                   |
| 20/10–24/11/2026 | Continuaron incrementos de mapa, movilidad, pruebas e interfaces administrativas en el historial original.                                                        | Entre otras, [PR #41](https://github.com/ddavid07/UniMovil/pull/41), [#44](https://github.com/ddavid07/UniMovil/pull/44) y [#49](https://github.com/ddavid07/UniMovil/pull/49).                                                                                             |
| 24–26/11/2026    | Se reconstruyó el baseline de la aplicación y se volvió a organizar la documentación principal en el repositorio. La historia anterior no se borró del grafo Git. | [PR #50](https://github.com/ddavid07/UniMovil/pull/50) y [PR #58](https://github.com/ddavid07/UniMovil/pull/58).                                                                                                                                                            |
| 26–27/11/2026    | Se normalizaron criterios, análisis INVEST, matriz de trazabilidad y guía de validación.                                                                          | [PR #59](https://github.com/ddavid07/UniMovil/pull/59), [#60](https://github.com/ddavid07/UniMovil/pull/60), [#62](https://github.com/ddavid07/UniMovil/pull/62), [#63](https://github.com/ddavid07/UniMovil/pull/63) y [#64](https://github.com/ddavid07/UniMovil/pull/64) |
| 27/11–18/12/2026 | Se integraron los incrementos de los Sprints 8–14 y su documentación de producto, arquitectura, pruebas y límites.                                                | [PR cerradas](https://github.com/ddavid07/UniMovil/pulls?q=is%3Apr+is%3Amerged); [planes de Sprint](../iterations/README.md).                                                                                                                                               |

La decisión de reconstruir una línea de implementación no elimina los commits previos: el historial del repositorio conserva trabajo desde septiembre y PR anteriores a `#50`. Las contribuciones se describen con evidencia de PR, no mediante líneas modificadas ni estimaciones de esfuerzo personal.

## 3. Equipo Scrum y organización

### 3.1. Equipo y responsabilidades

| Integrante     | Cuenta de GitHub                                   | Responsabilidad Scrum     |
| -------------- | -------------------------------------------------- | ------------------------- |
| Daniel David   | [`@ddavid07`](https://github.com/ddavid07)         | Product Owner y Developer |
| Naoufal Kebli  | [`@Naoufal33`](https://github.com/Naoufal33)       | Scrum Master y Developer  |
| Pablo Palacios | [`@pablopr06`](https://github.com/pablopr06)       | Developer                 |
| Pedro Cespón   | [`@pcespon`](https://github.com/pcespon)           | Developer                 |
| Charlie Fox    | [`@CharlieFox06`](https://github.com/CharlieFox06) | Developer                 |

El [marco de trabajo](../methodology/README.md) define responsabilidades, refinamiento, Sprint Goal, Sprint Backlog y [Definition of Done](../methodology/definition-of-done.md). Los Developers organizan el trabajo técnico; el Product Owner ordena el backlog y acepta el incremento respecto de criterios y evidencia.

### 3.2. Planificación, estimaciones y artefactos

Hay un plan versionado para cada Sprint del 1 al 14. Los planes enlazan objetivo, historias, criterios, dependencias, tareas, riesgos, verificación y resultado. El [índice de iteraciones](../iterations/README.md) enlaza cada plan, Sprint Backlog y cierre.

La línea base de requisitos de septiembre contiene prioridad cualitativa pero no puntos o tallas de esfuerzo por historia. El backlog vigente tiene columna de puntos y conserva `—` si no existe un valor verificable. En una conversación de planificación se mencionó un borrador de tres semanas; el Product Owner lo consideró irrealista y pidió retirar estimaciones temporales de los planes. No se encontró en el historial Git consultable el artefacto original, su cálculo ni una estimación aprobada. Por eso se registra la mención y su descarte, sin convertirla retrospectivamente en una línea base. El análisis detallado de requisitos y fuentes está en [historial del backlog](../backlog/history.md).

No se conservan métricas de velocidad fiables que permitan inferir capacidad o comparar productividad entre Sprints. Las tareas y criterios comprobados no se transforman en estimaciones de esfuerzo personal.

### 3.3. Reuniones y eventos Scrum

Los documentos de planificación son artefactos de trabajo; por sí solos no prueban quién asistió a una ceremonia ni en qué fecha se celebró. En los registros accesibles del repositorio y la Wiki no se localizaron actas de Sprint Review, Sprint Retrospective o Daily Scrum de los Sprints 1–14.

Desde el Sprint 8 hay decisiones de aceptación del Product Owner registradas en los cierres: S8 y S9 el 30/11, S10 el 02/12, S11 y S12 el 12/12, S13 el 16/12 y S14 el 18/12/2026. Son inspecciones/decisiones de producto documentadas, no evidencia de una Sprint Review del equipo o con stakeholders. La RTF del Grupo 6 identificó que no había registro contemporáneo de retrospectivas de S8 y S9; la evaluación de su acción de mejora en una retrospectiva real sigue pendiente. Los [planes](../iterations/) distinguen estas limitaciones y no se han generado actas retroactivas.

### 3.4. Aplicación del temario de la asignatura

Los artefactos se contrastaron con los materiales docentes sobre Agile/Scrum y estimación/planificación, ingeniería de requisitos e IEEE 830, gestión de riesgos e ISO/IEC 16085 (IEEE 1540), pruebas de software, equipos y liderazgo, procesos, planificación de proyectos, aseguramiento de calidad IEEE 730, gestión de configuración IEEE 828, métricas y RUP/UML/IEEE 1058. La relación completa de PDFs está en [materiales del curso](../assets/course-materials/README.md); los ejemplos concretos están enlazados desde requisitos, iteraciones, riesgos, ADR y validación.

## 4. Historias de usuario y Product Backlog

### 4.1. Catálogo y cambios

La línea base versionada del 29/09 tenía 68 historias. Los 68 identificadores continúan en el catálogo actual, que añade HU-099 para el cliente web público y HU-100 para coherencia visual/UX. El catálogo final contiene 70 historias, 359 criterios de aceptación y diez áreas. La comparación de identificadores entre esa línea base y los archivos actuales no encontró historias retiradas. Historias aplazadas o abiertas permanecen en el backlog y no se presentan como eliminadas.

La separación documental de octubre trasladó historias fuera del repositorio de código; no constituye por sí misma una retirada funcional. La reconstrucción del 25/11 recuperó las 68 historias iniciales. Entre el 26 y el 27/11 se normalizaron los criterios `HU-XXX.n`, se incorporó INVEST y se publicó una matriz de trazabilidad. Los cambios posteriores están enlazados a planes y PR desde el backlog.

El Product Backlog actual señala prioridad, orden, estado real, Sprint/corte y evidencia. Algunos elementos continúan abiertos o fuera del horizonte de esta versión, como HU-024, HU-028, HU-078 y HU-079. El [historial del backlog](../backlog/history.md) detalla lo que puede reconstruirse y qué fuentes antiguas ya no están disponibles para una comparación exhaustiva.

### 4.2. Límites de la reconstrucción histórica

El historial del repositorio principal y las revisiones disponibles de la Wiki se inspeccionaron. La comparación inicial/final confirma 68 identificadores conservados y dos añadidos; no se encontró un registro de retirada de una historia. El repositorio independiente `UniMovil-docs` se eliminó y la copia local `docs2` ya no está disponible. Si existió allí una historia o una decisión de baja que no se migró, no puede certificarse desde este checkout. Esta limitación se hace explícita para no convertir una búsqueda sin resultado en una afirmación absoluta.

## 5. Sprints, incrementos y aceptación

Los Sprints 1–7 consolidaron el mapa, búsqueda, ubicación, filtros, cliente web, rutas peatonales, transporte, recursos de movilidad, cuentas, privacidad y comunicación privada de incidencias. Sus incrementos se reconstruyeron y publicaron en [PR #50](https://github.com/ddavid07/UniMovil/pull/50), manteniendo los planes y resultados por separado.

| Sprint | Foco principal                                                      | Resultado y límites destacados                                                                                                           |
| ------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1–2    | Mapa, búsqueda, filtros y ubicación puntual                         | Mapa manual disponible sin ubicación; las pruebas nativas se registraron con los límites de plataforma de cada Sprint.                   |
| 3–4    | Cliente web, rutas a pie y transporte público                       | Web adaptable y datos GTFS programados; no hay ETA ni ruta ciclista validada.                                                            |
| 5      | Recursos de movilidad y certeza de accesibilidad                    | Se muestran procedencia y desconocidos; HU-024 sigue abierta por falta de datos confirmados.                                             |
| 6–7    | Cuentas, privacidad, favoritos e incidencias                        | Supabase local con datos sintéticos; no se habilitó un entorno de producción.                                                            |
| 8–9    | Gestión administrativa de incidencias, auditoría y avisos oficiales | Incrementos integrados y aceptados; actas de review/retrospectiva no localizadas.                                                        |
| 10     | Catálogo, accesibilidad, salud de datos y roles                     | Integrado y aceptado; la validación nativa indicada en el plan quedó exceptuada.                                                         |
| 11     | Transporte, importación GTFS y salud de fuentes                     | API, panel y clientes integrados; CI pasó; no se hizo validación nativa Android/iOS de ese Sprint.                                       |
| 12     | Preferencias, rutas guardadas/compartidas y notificaciones          | CI e integración local de Supabase pasaron; validación nativa exceptuada y riesgo registrado.                                            |
| 13     | Resiliencia, accesibilidad, ayuda y preparación de versión          | HU-094 aceptada; permanecen criterios abiertos de accesibilidad manual, soporte institucional e instalación física sobre versión previa. |
| 14     | Coherencia visual, tokens AA, teclado y experiencia de usuario      | Aceptado el 18/12 con T8 parcial; `HU-095.4` y la comprobación nativa de `HU-100.2` siguen abiertas.                                     |

Las referencias exactas de cada criterio, tarea, PR, prueba y decisión se conservan en [los planes de Sprint](../iterations/README.md), el [backlog](../backlog/product-backlog.md) y la [matriz de trazabilidad](../validation/traceability.md). El cierre administrativo de los 14 Sprints no significa que se hayan satisfecho criterios que los planes dejan expresamente abiertos.

## 6. Uso de GitHub y coordinación del trabajo

- **Repositorio y ramas:** el repositorio público contiene código, documentación, configuración, decisiones y workflows. La integración se realizó mediante PR y CI, no con commits directos a `main` para el cierre de los Sprints recientes.
- **Pull requests:** el corte base `4cf2680`, previo a esta PR de entrega, llega a la PR #143. A 18/12/2026, `gh pr list` muestra 20 PR fusionadas por `ddavid07`, 24 por `Naoufal33`, 18 por `pcespon`, 8 por `CharlieFox06` y 5 por `pablopr06`; hay además 3 de Dependabot. Estas cantidades cuentan PR fusionadas, no horas, dificultad o volumen de trabajo individual.
- **Actions y protecciones:** la configuración de protección verificada el 12/12 exigía checks de calidad/plataformas/navegador, análisis estático y revisión de dependencias, con cero aprobaciones obligatorias; las protecciones/settings se describen en [ADR-0006](../adr/0006-github-governance-and-ci.md). Los workflows están en [`.github/workflows`](../../.github/workflows/).
- **Issues:** el tracker está habilitado, pero no había Issues del repositorio registrados en la consulta del 18/12. Las historias y su orden se llevaron en los documentos del Product Backlog.
- **Projects:** la configuración del repositorio indica que Projects está habilitado. El acceso disponible para esta reconstrucción no permite inspeccionar sus tableros, por lo que la memoria no afirma cómo o si se utilizaron.
- **Wiki:** se utilizó para navegación, equipo/proceso, memoria y enlaces a los artefactos detallados. La Wiki complementa; `docs/` del repositorio principal conserva la fuente versionada.
- **Automatización:** GitHub Actions, Dependabot y controles de seguridad/calidad se mantienen como código en `.github/` y se verifican separadamente de Settings remotos.

## 7. Gestión de riesgos

El equipo mantuvo un registro RSGR con escalas de probabilidad y consecuencia, exposición, tratamiento, señales de seguimiento y respuesta. El documento [Plan de Riesgos](../risks/risk-management-plan.md) contiene las 13 fichas completas; no se sustituyen sus acciones por un resumen general.

Al cierre, algunos riesgos de mayor exposición son:

| Riesgo                                          | Exposición                   | Impacto que justifica la consecuencia                                                                                                                  | Tratamiento vigente                                                                                                          |
| ----------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| RG-02 · Accesibilidad no confirmada             | Probable × Crítica = `IN 16` | Una ruta o recurso presentado como accesible sin evidencia puede impedir el desplazamiento seguro y excluir a personas usuarias.                       | No afirmar accesibilidad no comprobada; mantener HU-024 abierta y exigir fuente/certeza.                                     |
| RG-06 · Operación con datos reales sin gobierno | Probable × Crítica = `IN 16` | Cuentas, ubicación e incidencias pueden contener datos personales; operar sin retención, soporte y moderación aprobados expone a usuarios y al equipo. | Entorno local y datos sintéticos; no hay Supabase, SMTP o moderación institucional de producción.                            |
| RG-10 · Uso de IA sin comprensión suficiente    | Probable × Crítica = `IN 16` | Código o documentos opacos reducen mantenibilidad y pueden ocultar errores de seguridad o requisitos.                                                  | PR pequeñas, lectura del diff, pruebas comprensibles y comprobación humana; sigue abierto. Véase [uso de IA](ai-usage.md).   |
| RG-05 · Validación nativa incompleta            | Frecuente × Seria = `H 15`   | Fallos de interacción, lector de pantalla o mapas propios de cada plataforma pueden escapar a automatización.                                          | Mantener criterios nativos abiertos; registrar dispositivo, lector y commit cuando se ejecute la prueba manual.              |
| RG-01 · Calidad y vigencia de datos OSM         | Probable × Seria = `H 12`    | Un lugar, acceso o tramo inexacto puede desviar a la persona o inducir una decisión errónea.                                                           | Trazar procedencia/fecha, ofrecer alternativa textual y no inferir atributos no confirmados.                                 |
| RG-07 · Vulnerabilidades de dependencias        | Ocasional × Crítica = `H 12` | Una vulnerabilidad explotable puede comprometer cuentas, datos o distribución del cliente.                                                             | Dependabot, revisión de dependencia y seguimiento de alertas; el corte del 18/12 registraba alertas abiertas según la ficha. |

La gravedad se justifica en términos del efecto si el riesgo ocurre; probabilidad/exposición se valoran con la matriz documentada. Cada ficha del plan añade medida, indicador o disparador, supervisión y respuesta. Los estados de dependencias y validaciones son los observados en la fecha de corte y no se presentan como resueltos por estar en una rama o PR abierta.

## 8. Revisiones Técnicas Formales

### 8.1. RTF realizada por UniMovil al Grupo 2

El equipo preparó una RTF documental del repositorio y Wiki de `barrib02/IS1` sobre las líneas base `3c00265` y `1c432eb`, el 30/11/2026. El jefe de revisión fue Daniel Candales Hernández y Pedro Cespón participó como revisor (en la portada del PDF original figura la errata «jefa» y sin tilde). El alcance se limitó a requisitos, planificación, riesgos, estructura de documentación y trazabilidad: no se evaluó el código ni se ejecutó la aplicación. El [informe original de ocho páginas](attachments/rtf-grupo2.pdf) forma parte de esta entrega.

El informe registró seis hallazgos: una prioridad alta, cuatro medias y una baja. Entre ellos: discrepancias de tamaño/prioridad en el resumen de 61 historias del Grupo 2; falta de un orden único del Product Backlog; criterios ambiguos y contradicciones INVEST/tamaño; seguimiento de riesgos difícil de verificar; trazabilidad imperfecta entre planes, daily y resultados; y navegación/identidad documental no uniforme. Esos tamaños y prioridades pertenecen al Grupo 2, no a UniMovil. El informe ordena acciones correctivas y criterios de cierre, pero no afirma que el equipo revisor las ejecutara por el grupo revisado.

### 8.2. RTF recibidas

| RTF                 | Hallazgos principales                                                                                                                                              | Acciones y estado documentado                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grupo 6, 30/11/2026 | Revisó documentación y trazabilidad de Sprints 1–9 sobre `cf29c17`; registró G-02, M-02, M-04 y L-01–L-03.                                                         | A-01 (caducidad de avisos) y A-04 (dirección geométrica del tramo) se corrigieron y probaron; A-03 actualizó RG-11/RG-13; A-05 actualizó índices; A-06 precisó cortes, SHA y conteos. A-02 documentó honestamente la falta de actas de S8–S9; evaluar la mejora en una retrospectiva real sigue pendiente. Véase el [acta y verificación](../meetings/2026-11-30-rtf-unimovil-grupo-6.md).     |
| Grupo 7, 30/11/2026 | Feedback sobre roles y riesgos, criterios/dependencias de autenticación, estructura de Sprint, ausencia de retrospectivas, DoD global y registro de prompts de IA. | Se dispone de un acta textual con recomendaciones y plan de acción; la página escaneada/firma que el texto menciona no estaba incluida en el archivo entregado. La Definition of Done global y refinamientos relacionados están en la documentación vigente; no se afirma cierre completo de acciones sin evidencia. Véase el [acta recibida](../meetings/2026-11-30-rtf-unimovil-grupo-7.md). |

## 9. Código, estrategia de pruebas y evidencia

### 9.1. Estrategia

Las pruebas se organizan por riesgo y límite arquitectónico:

- **Pruebas unitarias:** Jest para dominio, componentes y servicios del cliente; `tsx --test`/Node test en API, administración y scripts. Se incluyen casos negativos, roles, vigencia de datos, migraciones y errores.
- **Integración:** Supabase local con Docker y datos sintéticos para autenticación, RLS, migraciones, incidencias, almacenamiento y flujos administrativos. No se utilizaron cuentas reales.
- **Web:** Playwright prueba Chromium, Firefox y WebKit a `1280 × 800`, `390 × 844` y `320 × 640`; se comprueban flujos, teclado, ausencia de desbordamiento y casos de administración. WebKit automatizado no equivale a Safari real.
- **Builds y contratos:** exportaciones JavaScript, build de administración y `build:verify`; para la CI nativa, compilación Gradle Android y compilación/arranque en simulador iOS.
- **Regresión:** los defectos encontrados en integración y RTF se convierten en casos automatizados cuando la interfaz lo permite. La matriz [HU ↔ criterios ↔ pruebas](../validation/traceability.md) enlaza criterio, suite y límites.

### 9.2. Resultado verificado al corte

En el incremento de código `dce6df8`, integrado mediante [PR #140](https://github.com/ddavid07/UniMovil/pull/140), la evidencia registrada el 18/12 informa:

- **Jest:** 230 pruebas en 44 suites, incluyendo regresiones de pantallas secundarias y tokens.
- **API:** 104 pruebas; **administración:** 27; **scripts:** 14.
- **Calidad:** formato, ESLint, TypeScript estricto, `test:ci`, integración Supabase local y builds/exportaciones web pasaron en las ejecuciones documentadas.
- **Web:** smoke/matriz en Chromium, Firefox y WebKit, tres tamaños de ventana; prueba de teclado y roles de administración.
- **Android/iOS CI:** generación de APK debug y compilación, instalación y arranque en simulador de iPhone.
- **PR #143:** el cierre documental del Sprint 14 pasó los checks requeridos de calidad/plataformas/navegador y análisis estático. No modificó la aplicación; reutiliza la evidencia de código de `#140`.

Los detalles, las ejecuciones enlazadas y las excepciones están en la [verificación del Sprint 14](../iterations/sprint-14/verification.md), la [evidencia de builds del Sprint 13](../iterations/sprint-13/build-evidence.md) y la [guía reproducible](../validation/testing-and-rtf-demo.md).

### 9.3. Trabajo abierto y límites del build

No se ejecutaron los recorridos manuales de TalkBack y VoiceOver en teléfonos físicos. La automatización de simulador y las pruebas web no satisfacen esos criterios: `HU-095.4` y la comprobación nativa de mapa de `HU-100.2` siguen abiertas. También permanecen abiertos los criterios de canal institucional `HU-096.3/.4`, la instalación física sobre una versión previa `HU-098.4`, la cobertura transversal de auditoría para dominios futuros (`HU-097`) y la disponibilidad de datos de accesibilidad confirmados para `HU-024`.

El código no está conectado a servicios de producción: no hay proyecto gestionado de Supabase, SMTP institucional, proceso operativo de moderación ni proveedor de teselas seleccionado para un piloto público sostenido. La release no incluye credenciales. Para levantar los entornos locales se siguen los pasos de [README](../../README.md) y [desarrollo](../development/README.md).

## 10. Uso de IA generativa

El Product Owner declara que los cinco integrantes usaron activamente IA generativa tanto para código como para gestión documental. Las herramientas identificables en los registros son ChatGPT/Codex en las conversaciones conservadas con el Product Owner y GitHub Copilot coding agent en commits del repositorio. No se dispone de un inventario completo de herramienta/modelo por integrante ni de atribución por línea o archivo.

La IA asistió en análisis/refinamiento de requisitos, planificación, implementación, pruebas, depuración de CI y mantenimiento documental. La responsabilidad de prioridad, aceptación, integración y entrega correspondió al equipo. La memoria conserva ejemplos de prompts, refinamiento progresivo y límites de atribución en [Uso de IA generativa](ai-usage.md). El riesgo RG-10 permanece abierto: pasar CI no demuestra por sí solo que cada integrante comprenda cada módulo generado.

## 11. Contribuciones por integrante

La tabla combina los roles publicados y las PR fusionadas observables en GitHub a 18/12/2026. Las cantidades cuentan PR fusionadas por autor; no miden horas, calidad individual, autoría de líneas ni uso de IA. Los ejemplos apuntan a cambios representativos y no a una división exclusiva de todo el trabajo.

| Integrante                    | PR fusionadas | Trabajo visible en el historial (ejemplos)                                                                                                                                                                                                                                                              |
| ----------------------------- | ------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daniel David (`@ddavid07`)    |            20 | Dirección de producto y orden/refinamiento del backlog; reconstrucción del baseline y evolución documental (`#50`, `#58`, `#65`); decisiones/cierres PO y documentación de Sprints 8–14 (`#83`–`#85`, `#109`, `#134`–`#135`, `#143`); contribuciones de implementación y CI a lo largo del repositorio. |
| Naoufal Kebli (`@Naoufal33`)  |            24 | Refinamiento de requisitos, INVEST y criterios numerados; matriz de trazabilidad y guía de pruebas (`#59`, `#60`, `#62`–`#64`); flujos de incidencias y regresiones (`#69`–`#74`); implementación y documentación posterior en cliente y administración.                                                |
| Pedro Cespón (`@pcespon`)     |            18 | Motor de rutas y validación de sistema (`#41`); gestión de incidencias y RTF (`#66`, `#82`, `#90`–`#91`); administración, transporte/importación GTFS y pruebas de API (`#86`–`#87`, `#97`, `#117`).                                                                                                    |
| Pablo Palacios (`@pablopr06`) |             5 | Avisos y flujos de transporte (`#78`, `#99`); pruebas de administración/cliente (`#92`); cambios de ayuda/versión y revisión visual del incremento final (`#128`, `#140`).                                                                                                                              |
| Charlie Fox (`@CharlieFox06`) |             8 | Administración del campus y avisos (`#44`); cierre funcional/documental de Sprints 8–9 (`#76`–`#77`); pruebas administrativas (`#100`), mejoras visuales y validación de cliente/admin (`#94`, `#116`, `#136`–`#137`).                                                                                  |

Los enlaces individuales están en el [historial de PR fusionadas](https://github.com/ddavid07/UniMovil/pulls?q=is%3Apr+is%3Amerged) y los perfiles enlazados en la [página de contribuidores](https://github.com/ddavid07/UniMovil/graphs/contributors). Dependabot figura aparte y no se contabiliza como integrante.

## 12. Licencia, datos y distribución

El código del proyecto se licencia bajo Apache-2.0. Los datos de OpenStreetMap se rigen por ODbL; los datos de EMT conservan la licencia y atribución descritas en fuentes. La marca y el logotipo institucional UCM no quedan relicenciados por Apache-2.0. Los detalles de origen y atribución constan en [recursos](../assets/README.md) y [fuentes de datos](../development/data-sources.md).

La release `v0.1.0` contiene el snapshot de código fuente, esta memoria, la guía de entrega, materiales docentes referenciados y el informe RTF realizado al Grupo 2. GitHub ofrece los archivos fuente asociados al tag. No se distribuye una app binaria para tienda ni se configura un backend remoto.

## 13. Conclusión y estado de entrega

La entrega deja trazables el problema de producto, historias y backlog, decisiones técnicas, planes y cierres de Sprint, riesgos, pruebas, RTF, uso de IA y contribuciones. Los registros distinguen código integrado, pruebas ejecutadas, aceptación de producto y reuniones con acta; no se presentan como equivalentes.

El Release cierra la entrega académica de esta versión del proyecto, no el trabajo futuro del producto. Antes de cualquier piloto real quedan decisiones operativas y de datos, actualizaciones de dependencias y verificaciones manuales de plataforma. El estado y las acciones se conservan en el [Product Backlog](../backlog/product-backlog.md), el [Plan de Riesgos](../risks/risk-management-plan.md) y las excepciones de los Sprints correspondientes.
