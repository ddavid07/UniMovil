# Memoria del proyecto UniMovil

**Plataforma de orientación y movilidad para el Campus de Moncloa**

- **Asignatura:** Ingeniería del Software I.
- **Titulación:** Doble Grado en Ingeniería Informática y Matemáticas.
- **Centro:** Facultad de Informática, Universidad Complutense de Madrid (UCM).
- **Curso académico:** 2026/2027.
- **Fecha de corte documental:** 18 de diciembre de 2026.
- **Equipo y responsabilidades:** Equipo UniMovil. Las responsabilidades de Product Owner, Scrum Master y Developers se describen en la [metodología](../methodology/README.md).
- **Repositorio de código y documentación versionada:** [github.com/ddavid07/UniMovil](https://github.com/ddavid07/UniMovil).
- **Wiki del proyecto:** [Wiki de UniMovil](https://github.com/ddavid07/UniMovil/wiki).
- **Memoria académica final:** [Entrega 0.1.0](../delivery/final-report.md).

---

## Índice de contenidos

1. [Introducción y motivación](#1-introducción-y-motivación)
   1. [Contexto y problema](#11-contexto-y-problema)
   2. [Objetivos](#12-objetivos)
   3. [Alcance](#13-alcance)
2. [Metodología de desarrollo y proceso software](#2-metodología-de-desarrollo-y-proceso-software)
   1. [Enfoque incremental y responsabilidades](#21-enfoque-incremental-y-responsabilidades)
   2. [Eventos y registros](#22-eventos-y-registros)
   3. [Artefactos y Definition of Done](#23-artefactos-y-definition-of-done)
3. [Gestión de riesgos](#3-gestión-de-riesgos)
   1. [Identificación y tratamiento](#31-identificación-y-tratamiento)
   2. [Riesgos de cartografía y datos](#32-riesgos-de-cartografía-y-datos)
   3. [Riesgos de accesibilidad, privacidad y operación](#33-riesgos-de-accesibilidad-privacidad-y-operación)
4. [Requisitos y Product Backlog](#4-requisitos-y-product-backlog)
   1. [Perfiles y actores](#41-perfiles-y-actores)
   2. [Organización y prioridades](#42-organización-y-prioridades)
   3. [Historias principales y criterios](#43-historias-principales-y-criterios)
   4. [Estimación](#44-estimación)
5. [Arquitectura y diseño del sistema](#5-arquitectura-y-diseño-del-sistema)
   1. [Estructura del monorepo](#51-estructura-del-monorepo)
   2. [Cliente móvil y web pública](#52-cliente-móvil-y-web-pública)
   3. [API, cuentas e incidencias](#53-api-cuentas-e-incidencias)
   4. [Datos y cartografía](#54-datos-y-cartografía)
   5. [Toolchain y automatización](#55-toolchain-y-automatización)
6. [Registro de Sprints e incrementos](#6-registro-de-sprints-e-incrementos)
7. [Validación, conclusiones y trabajo futuro](#7-validación-conclusiones-y-trabajo-futuro)
   1. [Evidencia de validación](#71-evidencia-de-validación)
   2. [Límites vigentes](#72-límites-vigentes)
   3. [Conclusiones y siguientes incrementos](#73-conclusiones-y-siguientes-incrementos)

---

## 1. Introducción y motivación

### 1.1. Contexto y problema

El Campus de Moncloa reúne edificios universitarios, servicios, accesos, recursos de movilidad y conexiones de transporte. Una persona que no conoce el campus puede necesitar localizar un lugar, comparar cómo llegar o interpretar si un dato está confirmado y actualizado. Las aplicaciones cartográficas generales no siempre ofrecen el detalle, la cobertura o el contexto que necesita esa consulta dentro del campus.

La información sobre caminos, accesos y servicios puede proceder de fuentes con distinto nivel de precisión. Una geometría o etiqueta cartográfica no demuestra por sí sola que una entrada esté abierta, que un camino sea accesible o que un recurso siga operativo. UniMovil debe comunicar esas limitaciones y evitar presentar datos inciertos como confirmados.

### 1.2. Objetivos

El proyecto busca:

- Facilitar la orientación por el Campus de Moncloa mediante un mapa y una lista de lugares consultable.
- Permitir la búsqueda de lugares y servicios sin exigir una cuenta ni un permiso de ubicación.
- Ofrecer rutas peatonales y comparar alternativas de transporte cuando las fuentes disponibles permitan hacerlo.
- Mostrar procedencia, fecha y grado de certeza de la información relevante.
- Proteger los datos de cuenta, favoritos e incidencias mediante autorización en servidor y almacenamiento privado.
- Mantener una experiencia pública accesible desde Android, iOS y navegadores web, separando de ella la administración.

### 1.3. Alcance

El producto público tiene como plataformas objetivo Android, iOS y navegador web. El incremento publicado de los Sprints 1–7 incluye mapa y búsqueda, consulta puntual de ubicación, filtros, cliente web, servicios cercanos, rutas peatonales, información estática de EMT, recursos de movilidad, cuentas, favoritos e incidencias.

La administración es una aplicación separada (`apps/admin/`). Los incrementos de gestión de incidencias y auditoría del Sprint 8 (`#65`–`#74`), avisos oficiales del Sprint 9 (`#75`–`#78`) y catálogo/accesibilidad/salud de datos/cuentas del Sprint 10 están cerrados en `main`. El Sprint 11 (gestión e importación GTFS y salud de fuentes; `#97`–`#100`) fue aceptado el 12/12/2026 tras pasar CI; el cierre registra la excepción de validación nativa Android/iOS. El Sprint 12 se aceptó el 12/12/2026 y quedó integrado mediante PR #109: preferencias, rutas, enlaces compartidos, localización y buzón de notificaciones. CI pasó, incluida la integración local Supabase; las pruebas nativas Android/iOS no se ejecutaron y su riesgo queda registrado para este Sprint.

El Sprint 13 (resiliencia y estados de error, accesibilidad WCAG 2.2 AA, ayuda/versión `/help` y builds reproducibles con matriz Firefox/WebKit y CI nativa; `#115`–`#117`, `#128`, `#134`) fue aceptado el 16/12/2026 con criterios abiertos trazados (`HU-095.4` en móvil, `HU-096.3/.4` y comprobación física de `HU-098.4`). El Sprint 14 (tokens AA, primitivos UI, pulido del mapa, pantallas secundarias y administración; `#126`–`#131`, `#133`, `#136`, `#140`, `#143`) fue aceptado el 18/12/2026 con excepción limitada por falta de pruebas físicas con TalkBack/VoiceOver (`HU-095.4` y parte nativa de `HU-100.2`).

Quedan fuera de las capacidades actuales la llegada de autobuses en tiempo real, una red ciclista verificada, una ruta que pueda afirmarse accesible sin atributos confirmados, la publicación de incidencias reales desde el entorno de desarrollo, un servicio Supabase de producción y la navegación en interiores. El Product Backlog y los planes de Sprint registran el trabajo futuro y sus dependencias.

---

## 2. Metodología de desarrollo y proceso software

### 2.1. Enfoque incremental y responsabilidades

El proyecto utiliza Scrum como marco de trabajo. Cada incremento se planifica en torno a un Sprint Goal y se concreta mediante historias, criterios de aceptación, dependencias, riesgos, verificación y Definition of Done. Los planes se adaptan a la evidencia y al trabajo que realmente se puede completar; la selección definitiva de una historia pertenece a la planificación del Sprint correspondiente.

| Responsabilidad | Función en el proyecto                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Product Owner   | Maximiza el valor del producto y ordena el Product Backlog.                                                              |
| Scrum Master    | Facilita la comprensión y aplicación de Scrum, ayuda a hacer visibles los impedimentos y promueve la mejora del proceso. |
| Developers      | Construyen el Incremento, deciden cómo organizar el trabajo y mantienen el Sprint Backlog.                               |

La descripción del proceso, el refinamiento y la trazabilidad se mantienen en [Metodología de trabajo](../methodology/README.md). El material de la asignatura está en [course-materials](../assets/course-materials/README.md).

### 2.2. Eventos y registros

Scrum contempla Sprint Planning, Daily Scrum, Sprint Review y Sprint Retrospective. La metodología del proyecto describe su propósito y relación con los artefactos. Los planes de Sprint recogen alcance y resultados; las actas se conservan por separado en [docs/meetings/](../meetings/) cuando existen registros de reuniones.

La carpeta de reuniones contiene las RTF recibidas de los Grupos 6 y 7 y el acta de la RTF realizada por UniMovil al Grupo 1; la memoria de entrega adjunta también el informe RTF realizado por UniMovil al Grupo 2. Los planes distinguen las decisiones de aceptación del Product Owner de las reuniones. Los cinco integrantes validaron por videollamada la [retrospectiva final](../delivery/sprint-reviews-and-retrospectives.md). No se localizaron actas contemporáneas de retrospectivas de los Sprints 1–13 ni de Sprint Review o Daily Scrum de los Sprints 1–14. La acción M-02 de la RTF del Grupo 6 —evaluar una lista de comprobación documental en una retrospectiva real— sigue pendiente; no se ha creado un acta retroactiva.

### 2.3. Artefactos y Definition of Done

Los identificadores HU enlazan las necesidades con los criterios, el Product Backlog, los ADR, la implementación y la evidencia de cada Sprint. El [Product Backlog](../backlog/product-backlog.md) mantiene orden, prioridad, estado y evidencia; las fichas completas están en [user-stories](../requirements/user-stories/README.md).

La [Definición de Terminado](../methodology/definition-of-done.md) complementa los criterios de aceptación de cada historia. Para el proyecto, el trabajo terminado debe satisfacer esos criterios, disponer de pruebas adecuadas, conservar accesibilidad y privacidad, mantener actualizada la documentación relacionada y demostrar la verificación de las plataformas afectadas. Los planes distinguen la exportación de JavaScript de un build nativo y documentan las excepciones de validación.

---

## 3. Gestión de riesgos

### 3.1. Identificación y tratamiento

El [Plan de Reducción, Supervisión y Gestión del Riesgo](../risks/risk-management-plan.md) mantiene el registro transversal y su priorización. Cada plan de Sprint conserva los riesgos propios del incremento, sus señales y respuestas; los ADR documentan las consecuencias de decisiones arquitectónicas. El registro se revisa con la evidencia disponible y no convierte las propuestas de Sprints futuros en trabajo ya realizado.

### 3.2. Riesgos de cartografía y datos

| Riesgo o limitación                                                                           | Tratamiento vigente                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Las teselas estándar de OpenStreetMap tienen capacidad limitada y disponibilidad best-effort. | El uso se limita a navegación interactiva de bajo volumen, con identificación y atribución visibles, respeto a la caché y sin precarga ni descarga masiva. Antes de un piloto o publicación debe elegirse un proveedor adecuado. |
| La delimitación del campus procede de una geometría comunitaria de OpenStreetMap.             | Se conserva la versión, fecha y licencia; la aplicación la presenta como cobertura aproximada, no como linde oficial, catastral o de propiedad de la UCM.                                                                        |
| La red peatonal puede estar incompleta o desactualizada.                                      | El grafo local conserva fuente y fecha. La aplicación puede indicar que no hay ruta disponible y no sustituye los huecos por una línea recta presentada como camino.                                                             |
| El horario EMT es programado y no representa la operación en tiempo real.                     | El cliente muestra fuente y actualización; las incidencias operativas enlazan a EMT. La API de tiempos reales requiere una clave que no se incorpora al cliente.                                                                 |

Las fuentes, licencias, fechas y límites de cada conjunto están en [Fuentes de datos y atribuciones](../development/data-sources.md). Las decisiones sobre mapas, cobertura, rutas y transporte están en [ADR](../adr/README.md).

### 3.3. Riesgos de accesibilidad, privacidad y operación

- **Información de accesibilidad:** OpenStreetMap no acredita por sí solo que un acceso o camino sea accesible. Los atributos sin evidencia se muestran como desconocidos. HU-024 permanece abierta mientras no exista una ruta real respaldada por datos confirmados.
- **Validación nativa:** los Sprints 1–9 registran la excepción iOS por falta de macOS/Xcode, y los Sprints 10–12 documentan excepciones de validación nativa Android/iOS aceptadas para sus cierres. Desde el Sprint 13 (`ADR-0024`, `#117`), CI ejecuta compilación Android y arranque en simulador iOS, pero los Sprints 13 y 14 mantienen excepciones acotadas por ausencia de recorridos manuales físicos con TalkBack y VoiceOver (`HU-095.4`, parte nativa de `HU-100.2`) e instalación física sobre versión previa (`HU-098.4`). Las exportaciones JavaScript no cuentan como validación nativa.
- **Servicio gestionado y cuentas:** Supabase está elegido como plataforma objetivo y se usa localmente en los Sprints 6–14 con cuentas y datos sintéticos. No hay un proyecto Supabase remoto configurado; SMTP gestionado, alojamiento, titularidad y políticas institucionales siguen sin resolverse para operación con datos reales.
- **Incidencias:** los informes empiezan privados y las evidencias se guardan en un bucket privado. El panel de gestión y moderación local está implementado en `apps/admin` desde el Sprint 8 (`#65`–`#74`), pero no existe operación ni moderación institucional en producción; la consulta pública local se prueba con datos sintéticos.
- **Dependencias y mantenimiento:** cada Sprint conserva sus riesgos y comprobaciones en su plan. Los resultados históricos no se interpretan como una auditoría recién ejecutada.

---

## 4. Requisitos y Product Backlog

### 4.1. Perfiles y actores

El catálogo distingue cuatro roles de producto:

- **Público:** consulta información pública sin cuenta.
- **Usuario registrado:** accede a funciones privadas como favoritos e incidencias propias.
- **Gestor:** tramita incidencias y mantiene información cuando disponga de autorización.
- **Administrador:** gestiona roles y estados de cuentas, catálogo, accesibilidad, fuentes GTFS y consulta la auditoría inmutable en `apps/admin` (Sprints 8–11); la configuración operativa de producción queda fuera del entorno local.

La relación de una persona con la UCM es un dato opcional de perfil y no concede por sí sola permisos administrativos.

### 4.2. Organización y prioridades

El catálogo vigente contiene **70 historias de usuario y 359 criterios de aceptación**, organizados en diez áreas: cuentas; mapa, búsqueda y lugares; rutas y transporte; accesibilidad y recursos; incidencias y avisos; personalización y notificaciones; administración y datos; seguridad, privacidad y calidad; cliente público web; y coherencia visual y experiencia de usuario.

Los Sprints 1–7 están registrados como incrementos publicados mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50). Los Sprints 8–9 están cerrados e integrados (`#65`–`#78`). El Sprint 10 (`#85`–`#92`) fue aceptado con excepción de validación nativa Android/iOS. El Sprint 11 (`#97`–`#100`) fue aceptado el 12/12/2026 tras pasar CI, incluida la integración Docker de Supabase; su excepción Android/iOS consta en el cierre. El Sprint 12 (`#109`) quedó aceptado el 12/12/2026 tras pasar CI, incluida la integración Docker de Supabase; su excepción Android/iOS consta en el cierre. El Sprint 13 fue aceptado el 16/12/2026 con criterios de `HU-095`, `HU-096` y `HU-098` pendientes y registrados en el Product Backlog. El Sprint 14 fue aceptado el 18/12/2026 (`#143`) sobre `dce6df8`, manteniendo abiertas `HU-095.4` y la comprobación nativa de mapa de `HU-100.2`. `HU-097` permanece abierta para ampliar la cobertura de auditoría a dominios futuros.

El backlog mantiene HU-024 abierta porque todavía no se puede demostrar una ruta accesible respaldada por atributos confirmados. HU-099 tiene prioridad por acordar. Los detalles y estados por historia figuran en el [Product Backlog](../backlog/product-backlog.md).

### 4.3. Historias principales y criterios

Las historias utilizan el formato «Como [rol], quiero [objetivo], para [beneficio]». Sus fichas incluyen criterios de aceptación, reglas y dependencias. El catálogo aplica las tres C —tarjeta, conversación y confirmación— y la revisión INVEST para mejorar su comprensión, refinamiento y comprobabilidad.

Las historias de mayor presencia en los incrementos publicados son:

- **Mapa y búsqueda:** HU-010 y HU-013; filtros y ubicación puntual en HU-012 y HU-011.
- **Cliente web y movilidad:** HU-099 y HU-015; selección de origen/destino y rutas en HU-020, HU-021 y HU-023.
- **Transporte:** HU-022, HU-025, HU-026 y HU-027, con límites explícitos para bicicleta y datos en tiempo real.
- **Accesibilidad y recursos:** HU-024 y HU-040–045, con procedencia y certeza de los atributos.
- **Cuentas e incidencias:** HU-001–006, HU-014, HU-060 y HU-050–053, respaldadas por autorización de API, almacenamiento privado y pruebas locales con datos sintéticos.
- **Gestión, avisos, catálogo y transporte administrativo (Sprints 8–11):** HU-054–059, HU-016, HU-070–077 y HU-080, con auditoría inmutable (`HU-097`), importación atómica GTFS y salud de datos.
- **Personalización, resiliencia, accesibilidad, ayuda y coherencia visual (Sprints 12–14):** HU-007, HU-017, HU-029, HU-061–066, HU-092–096, HU-098 y HU-100.

Los criterios completos y sus reglas son la fuente de verdad; esta lista resume el alcance sin duplicar las fichas.

### 4.4. Estimación

El Product Backlog utiliza un guion en la columna de puntos cuando no existe un valor vigente registrado. La revisión de la primera línea base y del historial recuperable no encontró estimaciones numéricas de esfuerzo por historia; véase la [reconstrucción histórica del backlog](../backlog/history.md), que también separa la mención conversacional a un borrador de tres semanas de una estimación aprobada. La prioridad indica importancia funcional relativa y no establece por sí sola un orden de ejecución ni una fecha.

---

## 5. Arquitectura y diseño del sistema

### 5.1. Estructura del monorepo

El repositorio utiliza npm Workspaces y mantiene estos componentes:

| Ruta                | Responsabilidad y estado                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/mobile/        | Aplicación Expo para Android e iOS y cliente público exportable a web.                                                                                                                      |
| apps/api/           | API NestJS para salud, identidad, cuentas, incidencias, avisos oficiales, catálogo/accesibilidad, roles, transporte/GTFS, personalización, enlaces compartidos, notificaciones y auditoría. |
| packages/contracts/ | Esquemas Zod, tipos compartidos y validación de cobertura aproximada del campus.                                                                                                            |
| supabase/           | Configuración reproducible del stack local de Supabase.                                                                                                                                     |
| apps/admin/         | Aplicación administrativa React/Vite (incidencias, avisos, catálogo, accesibilidad, salud de datos, cuentas/roles, auditoría y gestión GTFS en Sprints 8–11).                               |

Las migraciones de PostgreSQL se mantienen con Drizzle en apps/api/drizzle/. El cliente y el API comparten los contratos disponibles desde packages/contracts/.

### 5.2. Cliente móvil y web pública

El cliente móvil utiliza Expo, React Native, Expo Router, TypeScript estricto y MapLibre React Native. El mapa nativo requiere código nativo y un development build; Expo Go no es una vía suficiente de validación.

La exportación web comparte el proyecto Expo y emplea React Native Web. En navegador, el mapa utiliza Leaflet/React Leaflet mediante componentes específicos de web; en móvil utiliza MapLibre. El cliente público permite consultar el mapa y buscar sin cuenta ni permiso de ubicación. La consulta puntual de posición es opcional, requiere una acción expresa y mantiene la coordenada en memoria.

Las rutas peatonales se calculan localmente con un grafo de OpenStreetMap y Dijkstra. El punto más cercano solo se conecta dentro del límite documentado; la interfaz identifica distancia y duración como estimaciones y comunica falta de cobertura o conectividad.

### 5.3. API, cuentas e incidencias

La API NestJS ofrece REST y documentación OpenAPI. En los incrementos implementados (Sprints 6–13) gestiona salud, Auth, perfil, favoritos, reportes y moderación de incidencias, auditoría administrativa, avisos oficiales, catálogo de lugares/categorías, accesibilidad, salud de datos, gobierno de roles, transporte/importación GTFS, preferencias, rutas guardadas, historial reciente, buzón de notificaciones y normalización de errores HTTP. La autorización se comprueba en el servidor a partir de la identidad validada; ocultar controles en la interfaz no concede permisos.

Supabase es la plataforma elegida para PostgreSQL/PostGIS, Auth y Storage. La implementación y las pruebas de los Sprints 6–14 utilizan la instancia local con datos ficticios, y Drizzle conserva esquema y migraciones (`0000`–`0009`). No existe una instancia remota configurada para el producto.

En móvil, las sesiones utilizan almacenamiento seguro del sistema a través de Expo SecureStore. En web, la sesión se media mediante un BFF NestJS con cookie segura, controles de origen/CSRF y tokens de renovación protegidos en servidor. Las evidencias de incidencias se validan, normalizan, privan de metadatos EXIF y guardan en un bucket privado; no se sirven como enlaces públicos persistentes.

### 5.4. Datos y cartografía

Los principales conjuntos locales son:

- **Lugares:** catálogo de 20 puntos de referencia derivados de OpenStreetMap, comprobados el 23 de noviembre de 2026 y conservados con fuente, licencia y fecha.
- **Cobertura del campus:** polígono del objeto OSM way 30648317, versión 110 y comprobación del 24 de noviembre de 2026. Es una referencia cartográfica aproximada, no una delimitación oficial.
- **Red peatonal:** extracto OSM con snapshot consultado el 25 de noviembre de 2026, limitado por el polígono de cobertura y publicado bajo ODbL 1.0.
- **Transporte EMT:** snapshot GTFS oficial consultado el 25 de noviembre de 2026, con 25 líneas y 65 paradas del campus, calendario y horarios programados. No incorpora llegadas en tiempo real.

El mapa base usa teselas raster estándar de OpenStreetMap para navegación interactiva de bajo volumen. Se conserva la atribución, no se precargan teselas y el mapa base no ofrece uso offline. El proveedor debe reevaluarse antes de un piloto o publicación.

### 5.5. Toolchain y automatización

La toolchain fijada usa Node.js 26.13.1, npm 11.20.0, TypeScript estricto, ESLint, Prettier, Jest, `tsx --test` y Playwright. La integración continua versionada (`.github/workflows/ci.yml` y `.github/workflows/native-builds.yml`, `ADR-0024`) se activa para pull requests contra `main` y cambios en `main`; ejecuta formato, lint, typecheck, `test:ci`, `test:scripts`, `api:test`, `admin:test`, `admin:build`, integración local con Supabase, compatibilidad Expo, exportaciones Android/iOS/web, `build:verify`, `test:admin-web`, smoke web en Chromium, el job paralelo `web-browser-matrix` (Firefox y WebKit) y compilaciones nativas limpias de Android y simulador iOS.

Los workflows de CodeQL y Dependency Review y la configuración de Dependabot también están versionados. En la inspección de solo lectura del 12 de diciembre de 2026 se comprobó que `main` requiere pull request y tres checks, no exige aprobaciones, bloquea force-push y borrado y aplica las reglas a administradores. Auto-merge está habilitado; merge commits y squash están permitidos y rebase merge está deshabilitado. No hay rulesets. Dependabot security updates, secret scanning y push protection se comprobaron el 26 de noviembre; la detección de patrones no asociados a proveedores estaba deshabilitada. `Analyze TypeScript` es uno de los tres checks requeridos; CodeQL no figura en esa lista y GitHub code scanning default setup figura como `not-configured`. El detalle se mantiene en [ADR-0006](../adr/0006-github-governance-and-ci.md); estos valores pueden cambiar.

Las decisiones de arquitectura y configuración aceptadas se encuentran en los [24 ADR del proyecto](../adr/README.md).

---

## 6. Registro de Sprints e incrementos

| Sprint                                                                            | Incremento y estado                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [1 — mapa y búsqueda](../iterations/sprint-01/README.md)                          | Mapa del campus, delimitación, marcadores, atribución y búsqueda local. Se registró validación nativa Android; iOS nativo quedó como excepción aceptada.                                                                                                                                                                                                                                     |
| [2 — ubicación y filtros](../iterations/sprint-02/README.md)                      | Consulta puntual de ubicación en primer plano y filtros de categorías, manteniendo el mapa manual. Android se validó; iOS nativo quedó como excepción aceptada.                                                                                                                                                                                                                              |
| [3 — web pública, cercanía y rutas peatonales](../iterations/sprint-03/README.md) | Cliente web adaptable, servicios cercanos y rutas sobre el grafo OSM. Se registraron pruebas de Chromium y Android; iOS nativo quedó como excepción aceptada.                                                                                                                                                                                                                                |
| [4 — EMT y rutas multimodales](../iterations/sprint-04/README.md)                 | GTFS estático de EMT, paradas, horarios y comparación de alternativas directas. No ofrece llegadas en tiempo real ni una ruta ciclista verificada.                                                                                                                                                                                                                                           |
| [5 — accesibilidad y recursos](../iterations/sprint-05/README.md)                 | Recursos con fuente y estado de certeza, preferencias de sesión y prevención de afirmaciones no verificadas. HU-024 continúa abierta.                                                                                                                                                                                                                                                        |
| [6 — cuentas y favoritos](../iterations/sprint-06/README.md)                      | API, Auth, perfil, favoritos privados y sesiones web seguras, comprobados con Supabase local y cuentas sintéticas. No se habilitó servicio alojado ni SMTP gestionado.                                                                                                                                                                                                                       |
| [7 — incidencias](../iterations/sprint-07/README.md)                              | Envío privado, evidencias protegidas e historial propio; la consulta pública se comprobó con datos sintéticos. No se implementaron el panel de moderación ni la publicación de incidencias reales.                                                                                                                                                                                           |
| [8 — gestión de incidencias y auditoría](../iterations/sprint-08/README.md)       | Cerrado e integrado en `main` (`#65`–`#74`): roles, máquina de estados, auditoría, protección de evidencias, `apps/admin`, historial propio y confirmaciones en móvil/web (`api:test` `34/34`, `admin:test` `9/9`, `test:ci` `69/69`, `test:web` y CI Supabase en verde). Exportación Hermes Android (`export:android`) y bundles web verificados.                                           |
| [9 — avisos y restricciones](../iterations/sprint-09/README.md)                   | Cerrado: ciclo de vida de avisos (`ADR-0019`), contratos, migración `0005`, `NoticesService`, vista administrativa en `apps/admin`, auditoría inmutable, pantalla pública `/notices` (`NoticesScreen.tsx`), banner de afección a rutas (`RoutePlanner.tsx`), `api:test` `34/34`, `admin:test` `9/9`, `test:ci` `84/84`, `typecheck` (4 workspaces) y smoke test web multi-viewport en verde. |
| [10 — administración de catálogo](../iterations/sprint-10/README.md)              | Integrado en `main` (`#85`–`#87`, `#89`, `#92`: `ADR-0020`, migración `0006`, gestión administrativa y consumo público de catálogo/accesibilidad/salud/roles). CI de PR #92, incluida integración Supabase local y exportaciones/plataformas, pasó; el Product Owner aceptó el incremento. La validación nativa Android no se ejecutó y está documentada como excepción.                     |
| [11 — importación y salud de fuentes](../iterations/sprint-11/README.md)          | Cerrado y aceptado el 12/12/2026: `ADR-0021`, migración `0007`, API/importación GTFS, administración y clientes públicos (`#97`–`#99`); CI de PR #100 pasó RBAC, ZIP hostil, Supabase local, exportaciones y smoke web. Validación nativa Android/iOS exceptuada y riesgo aceptado.                                                                                                          |
| [12 — preferencias y notificaciones](../iterations/sprint-12/README.md)           | Cerrado y aceptado el 12/12/2026 mediante PR #109: ADR-0022/0023, migraciones `0008`/`0009`, preferencias, rutas, historial, enlaces, localización y buzón privado. CI de Supabase local, exportaciones y smoke web pasaron. Validación nativa Android/iOS exceptuada y riesgo aceptado.                                                                                                     |
| [13 — resiliencia y preparación de versión](../iterations/sprint-13/README.md)    | Sprint aceptado por el PO el 16/12/2026: `HU-094` completa; accesibilidad web comprobada hasta #133; permanecen pendientes TalkBack/VoiceOver nativos, canal institucional (`HU-096.3/.4`) e instalación física app-sobre-app (`HU-098.4`).                                                                                                                                                  |
| [14 — pulido visual y accesibilidad](../iterations/sprint-14/README.md)           | Aceptado por el PO el 18/12/2026 con excepción limitada. Cortes 14.1–14.4 (#126, #127, #129–#131), seguimiento web #133, mejoras UX #136 y auditoría visual ampliada #140. T8 queda parcial; `HU-095.4` y la comprobación nativa de mapa de `HU-100.2` siguen abiertas.                                                                                                                      |

Los Sprints 1–14 están cerrados por aceptación del Product Owner, con límites y excepciones registrados. Sprint 13 conserva criterios abiertos de `HU-095`, `HU-096` y `HU-098`. Sprint 14 se aceptó el 18/12/2026 sobre el incremento de código `dce6df8`, con T8 parcial; `HU-095.4` y la comprobación nativa de mapa de `HU-100.2` permanecen abiertas hasta verificarlas en dispositivos físicos. Esta decisión no acredita conformidad completa ni autorización de distribución. La retrospectiva de cierre quedó validada por los cinco integrantes. No consta una Sprint Review formal con las partes interesadas. La [memoria de entrega](../delivery/final-report.md) reúne la reconstrucción histórica, la evidencia y estas limitaciones.

---

## 7. Validación, conclusiones y trabajo futuro

### 7.1. Evidencia de validación

Los informes de Sprint registran las comprobaciones realizadas en cada incremento. Entre ellas figuran pruebas de dominio, componentes, API e integración con Supabase local, validación de builds, exportaciones de plataformas y recorridos web. La evidencia se consulta en cada [plan y cierre de Sprint](../iterations/README.md); esta memoria no suma resultados de ejecuciones distintas en una cifra única.

La matriz de navegador automatizada cubre Chromium, Firefox y WebKit en escritorio (`1280 × 800`), ventana estrecha (`390 × 844`) y reflow WCAG (`320 × 640`) conforme a `ADR-0024`. WebKit no acredita Safari real ni sustituye pruebas manuales con lectores de pantalla. En el Sprint 13 (`PR #117`), el workflow `.github/workflows/native-builds.yml` compiló el APK debug de Android en `ubuntu-latest` y compiló, instaló y arrancó la aplicación en simulador iOS en `macos-latest`, aunque siguen pendientes los recorridos manuales interactivos con TalkBack y VoiceOver en dispositivos.

Las comprobaciones con autenticación, cuentas, favoritos e incidencias usan Supabase local e identidades sintéticas. Las pruebas no enviaron mensajes a cuentas reales y no existe un entorno de producción configurado.

### 7.2. Límites vigentes

- Los recorridos interactivos manuales con TalkBack y VoiceOver en dispositivos Android e iOS siguen pendientes de registro, aunque la compilación Android y el arranque en simulador iOS están automatizados en CI (`ADR-0024`).
- No existe un canal institucional de soporte aprobado, por lo que `HU-096.3` y `HU-096.4` permanecen abiertos.
- HU-024 sigue abierta hasta poder respaldar una ruta accesible con atributos confirmados.
- La red cartográfica es comunitaria y puede no reflejar aperturas, obras, accesos ni condiciones actuales.
- Los horarios EMT son programados; la aplicación no ofrece información ETA ni incidencias sincronizadas.
- No existe red ciclista verificada para calcular rutas en bicicleta.
- La instancia gestionada Supabase, SMTP, políticas institucionales de privacidad/retención y proceso de moderación no están configurados.
- La aplicación administrativa (`apps/admin`) cubre en los Sprints 8–11 la gestión y auditoría de incidencias, avisos oficiales, catálogo de lugares/categorías, accesibilidad, salud de datos, cuentas/roles y transporte GTFS con datos locales/sintéticos. La gestión operativa institucional y un servicio alojado no están configurados.

### 7.3. Conclusiones y siguientes incrementos

Los primeros siete incrementos establecen una base pública de mapa, búsqueda y movilidad y amplían después la experiencia con cuentas e incidencias. La documentación mantiene separados los hechos comprobados, las fuentes externas, las decisiones aceptadas y los planes futuros. El estado detallado de cada historia se conserva en el Product Backlog y no se deduce solo de que exista código.

El trabajo de los Sprints 8–14 está aceptado, con criterios pendientes conservados como trabajo abierto. Sprint 14 integra los cortes 14.1–14.4 (#126, #127, #129–#131), corrección de teclado/web #133, mejoras UX #136 y auditoría de pantallas secundarias #140. El PO aceptó el incremento el 18/12/2026 con una excepción limitada para `HU-095.4` y la comprobación nativa de `HU-100.2`. La validación de la retrospectiva final mantiene esas excepciones.
