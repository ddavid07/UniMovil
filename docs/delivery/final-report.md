# Memoria de entrega final — UniMovil 0.1.0

| Dato           | Valor                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Asignatura     | Ingeniería del Software I · Curso 2026–2027                                                                            |
| Equipo         | UniMovil · Campus de Moncloa, Universidad Complutense de Madrid                                                        |
| Product Owner  | Daniel David (`@ddavid07`)                                                                                             |
| Fecha de corte | 18/12/2026                                                                                                             |
| Release        | [`entrega-final-2026-r2`](https://github.com/ddavid07/UniMovil/releases/tag/entrega-final-2026-r2) · entrega académica |
| Repositorio    | [github.com/ddavid07/UniMovil](https://github.com/ddavid07/UniMovil)                                                   |

## Resumen

UniMovil es un producto para que estudiantes y visitantes se orienten y planifiquen desplazamientos por el Campus de Moncloa. La entrega reúne una aplicación móvil Android/iOS, un cliente web público, una API y una aplicación administrativa separada. El producto cubre mapa y búsqueda, rutas peatonales, horarios estáticos de transporte, información de accesibilidad con procedencia explícita, cuentas y datos privados, incidencias, avisos oficiales y herramientas administrativas.

La evolución documentada abarca desde la línea base inicial del 29/09/2026 hasta el cierre del Sprint 14 el 18/12/2026. El repositorio conserva el historial de commits y PR anteriores a la reconstrucción de noviembre. La release es un snapshot de código y memoria para la entrega académica; **no** es una publicación en tiendas ni una autorización para operar con datos reales.

Las historias completas, sus criterios y su estado se mantienen en el [catálogo de historias](../requirements/user-stories/README.md) y el [Product Backlog](../backlog/product-backlog.md). Los 14 planes y cierres están en el [índice de Sprints](../iterations/README.md). Los anexos reúnen los planes, el catálogo, las RTF recibidas y las fichas de riesgo. El informe de la RTF al Grupo 2 se adjunta por separado en su formato original.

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

| Integrante          | Cuenta de GitHub                                   | Responsabilidad Scrum     |
| ------------------- | -------------------------------------------------- | ------------------------- |
| Daniel David        | [`@ddavid07`](https://github.com/ddavid07)         | Product Owner y Developer |
| Naoufal Kebli       | [`@Naoufal33`](https://github.com/Naoufal33)       | Scrum Master y Developer  |
| Pablo Palacios Rico | [`@pablopr06`](https://github.com/pablopr06)       | Developer                 |
| Pedro Cespón        | [`@pcespon`](https://github.com/pcespon)           | Developer                 |
| Charlie Fox         | [`@CharlieFox06`](https://github.com/CharlieFox06) | Developer                 |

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

### 5.1. Cómo cambió la planificación

La tabla reconstruye la relación entre el objetivo seleccionado y las dependencias de cada incremento a partir de los planes. Las razones son una lectura técnica de la secuencia documentada. Cada enlace conserva la selección de historias, los criterios, las tareas y el resultado del Sprint. Los anexos reproducen las 134 tareas y las fichas del catálogo.

| Plan                                                              | Decisión de alcance y dependencia                                                                                           | Resultado y límite                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [1 · Orientación sin registro](../iterations/sprint-01/README.md) | Empezar por localizar un lugar sin cuenta ni GPS permite probar la utilidad del mapa de forma independiente.                | Mapa manual, marcadores, atribución y búsqueda local. Android se validó y la validación de iOS quedó exceptuada.                                  |
| [2 · Ubicación opcional](../iterations/sprint-02/README.md)       | Con el mapa manual disponible, se puede añadir cercanía sin bloquear a quien deniegue el permiso.                           | Ubicación puntual y filtros de categorías. El mapa manual siguió disponible. Se validó Android y se exceptuó iOS.                                 |
| [3 · Web y rutas a pie](../iterations/sprint-03/README.md)        | La búsqueda proporciona destinos. El grafo peatonal permite comparar el recorrido con la simple distancia al destino.       | Cliente web adaptable, servicios cercanos y rutas sobre el grafo OSM. Se probaron Chromium y Android y se exceptuó iOS.                           |
| [4 · Transporte público](../iterations/sprint-04/README.md)       | El trayecto a pie permite conectar origen, parada y destino. El GTFS estático limita lo que cabe prometer al viajero.       | Paradas, horarios programados y comparación de alternativas directas. Quedaron fuera las llegadas en tiempo real y la ruta ciclista verificada.   |
| [5 · Accesibilidad](../iterations/sprint-05/README.md)            | Una ruta calculable puede tener barreras desconocidas. La planificación incorpora la procedencia de los atributos.          | Recursos y preferencias de sesión. HU-024 permanece abierta por falta de datos de accesibilidad confirmados.                                      |
| [6 · Cuentas y favoritos](../iterations/sprint-06/README.md)      | Guardar lugares entre sesiones introduce identidad y aislamiento de datos, innecesarios en la búsqueda pública.             | API, perfiles y favoritos privados comprobados con cuentas sintéticas y Supabase local. Sin servicio alojado ni SMTP gestionado.                  |
| [7 · Envío de incidencias](../iterations/sprint-07/README.md)     | La identidad permite separar el historial propio de la consulta pública antes de ofrecer herramientas de gestión.           | Envío privado, evidencias protegidas e historial propio. La consulta pública se probó con datos sintéticos.                                       |
| [8 · Gestión de incidencias](../iterations/sprint-08/README.md)   | Recibir incidencias exige definir quién puede cambiar su estado y qué información queda reservada al personal.              | Roles, gestión, auditoría y protección de evidencias. La regresión de HU-055 comprueba que las notas internas se omiten en la vista propia.       |
| [9 · Avisos oficiales](../iterations/sprint-09/README.md)         | Un aviso con vigencia y efecto sobre la ruta requiere un circuito de publicación distinto al reporte de un usuario.         | Ciclo de vida de avisos, pantalla pública y advertencias en rutas. El PO aceptó los Sprints 8 y 9 el 30/11.                                       |
| [10 · Catálogo y permisos](../iterations/sprint-10/README.md)     | La edición del catálogo exige controlar permisos y evitar que el cliente publique atributos sin respaldo.                   | Gestión administrativa y consumo público del catálogo y la accesibilidad. Aceptación el 02/12 con excepción de validación nativa Android.         |
| [11 · Importación GTFS](../iterations/sprint-11/README.md)        | La vigencia de los horarios depende de renovar una fuente externa sin dejar visibles conjuntos incompletos.                 | Validación e importación atómica, panel y clientes. Aceptado el 12/12 con validación nativa exceptuada.                                           |
| [12 · Preferencias y rutas](../iterations/sprint-12/README.md)    | Guardar y compartir itinerarios exige delimitar los datos privados del titular y el contenido de un enlace.                 | Preferencias, historial, enlaces, localización y buzón privado. Aceptado el 12/12 con validación nativa exceptuada.                               |
| [13 · Preparación de versión](../iterations/sprint-13/README.md)  | El aumento de superficies obliga a distinguir exportación, compilación y uso real de cada plataforma.                       | HU-094 aceptada el 16/12. Quedaron pendientes los lectores nativos, el canal de soporte institucional y la instalación sobre la versión anterior. |
| [14 · Coherencia y teclado](../iterations/sprint-14/README.md)    | Los cambios comunes de diseño se distribuyen por pantalla para aislar regresiones sin alterar contratos ni identificadores. | Aceptado el 18/12 con T8 parcial. HU-095.4 y la comprobación nativa del mapa de HU-100.2 permanecen abiertas.                                     |

### 5.2. Cómo se incorporaron los hallazgos

La [RTF del Grupo 6](../meetings/2026-11-30-rtf-unimovil-grupo-6.md) mostró que comprobar los avisos al cargar la pantalla dejaba sin cubrir su caducidad durante el uso. Las correcciones de [#82](https://github.com/ddavid07/UniMovil/pull/82) y [#91](https://github.com/ddavid07/UniMovil/pull/91) conectan los hallazgos con los cambios de producto y documentación. En el Sprint 14, el fallo intermitente al seleccionar un marcador llevó a repetir el gesto en una ventana estrecha antes de ampliar la matriz de navegadores. La [verificación](../iterations/sprint-14/verification.md) registra el cambio de 4 fallos en 18 intentos a 18 aciertos en 18.

Estos ejemplos muestran cómo se ajustó la verificación ante un defecto observado. La ausencia de actas impide atribuir los ajustes a una retrospectiva concreta.

Las referencias exactas de cada criterio, tarea, PR, prueba y decisión se conservan en [los planes de Sprint](../iterations/README.md), el [backlog](../backlog/product-backlog.md) y la [matriz de trazabilidad](../validation/traceability.md). El cierre administrativo de los 14 Sprints no significa que se hayan satisfecho criterios que los planes dejan expresamente abiertos.

## 6. Uso de GitHub y coordinación del trabajo

- **Repositorio y ramas:** el repositorio público contiene código, documentación, configuración, decisiones y workflows. La integración se realizó mediante PR y CI, no con commits directos a `main` para el cierre de los Sprints recientes.
- **Pull requests.** El [índice por integrante](pull-requests.md) recoge 76 propuestas del equipo y 3 de Dependabot fusionadas directamente en `main` hasta la PR #147. La consulta del 18/12/2026 usa el autor de la propuesta y el destino de la fusión.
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

### 8.1. RTF realizada por UniMovil al Grupo 1

Naoufal Kebli y Pablo Palacios Rico prepararon la RTF del proyecto `App Salud / SaludOS` examinando la documentación de su Wiki (Historias de Usuario, Análisis de Riesgos con matriz SQAS-SEI, Plan RSGR, Sprints 0–4, Definition of Done y documentación de pruebas) contrastada con su repositorio hasta el commit del 26/11/2026, enviando el informe previo (`ACTA_RTF_APP_SALUD.md`) con dos días de antelación respecto a la reunión celebrada el 27/11/2026 con Andrés Cuevas y Alberto Vilches (en las tablas finales del acta original figura por errata «Grupo 2» junto a App Salud, correspondiendo dicho proyecto al Grupo 1). El [acta completa de la reunión](../meetings/2026-11-27-rtf-grupo-1-app-salud.md) forma parte de esta entrega.

La reunión se centró en la gestión del proyecto y la coherencia documental de la Wiki (derivando al backlog técnico los hallazgos dependientes de código) y registró 16 problemas: 5 críticos/graves, 10 mayores/moderados y 1 menor/leve (índice ponderado 81). Entre ellos: confirmación optimista en alertas SOS y avisos sin dispositivos, historias marcadas como completadas o entregadas en el Sprint 4 en curso sin evidencia verificada, ambigüedad terminológica clínica («sin confirmar» frente a «medicación olvidada»), contradicciones entre historias y Plan RSGR, cruces SQAS-SEI erróneos/duplicados/RGPD incompleto en riesgos, desfase en recuentos de pruebas e IDs de historias tras renumerar, criterios sin revisar bajo INVEST y enlaces rotos. El grupo revisado aceptó 10 hallazgos íntegramente y 6 con matiz o justificación parcial (0 rechazados), acordándose la decisión **«Se acepta con cambios»** con 29 acciones (`A-01`–`A-29`).

### 8.2. RTF realizada por UniMovil al Grupo 2

El equipo preparó una RTF documental del repositorio y Wiki de `barrib02/IS1` sobre las líneas base `3c00265` y `1c432eb`, el 30/11/2026. El jefe de revisión fue Daniel Candales Hernández y Pedro Cespón participó como revisor (en la portada del PDF original figura la errata «jefa» y sin tilde). El alcance se limitó a requisitos, planificación, riesgos, estructura de documentación y trazabilidad: no se evaluó el código ni se ejecutó la aplicación. El [informe original de ocho páginas](attachments/rtf-grupo2.pdf) forma parte de esta entrega.

El informe registró seis hallazgos: una prioridad alta, cuatro medias y una baja. Entre ellos: discrepancias de tamaño/prioridad en el resumen de 61 historias del Grupo 2; falta de un orden único del Product Backlog; criterios ambiguos y contradicciones INVEST/tamaño; seguimiento de riesgos difícil de verificar; trazabilidad imperfecta entre planes, daily y resultados; y navegación/identidad documental no uniforme. Esos tamaños y prioridades pertenecen al Grupo 2, no a UniMovil. El informe ordena acciones correctivas y criterios de cierre, pero no afirma que el equipo revisor las ejecutara por el grupo revisado.

### 8.3. RTF recibidas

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

### 9.4. Diseño de pruebas y cobertura del cliente

La [prueba de localización de avisos](../../apps/mobile/src/features/notices/domain/notice-location.test.ts) compara coordenadas explícitas, un lugar de referencia y un aviso sin posición fiable. También excluye avisos fuera de vigencia. La [prueba del mapa web](../../apps/mobile/src/features/campus/map/LeafletCampusMap.web.test.tsx) comprueba que la cámara se mantiene al actualizar la selección. Los dos niveles permiten separar una regla de dominio de una regresión de interfaz.

El 18/12/2026 se ejecutó Jest sobre el código de [`741c341`](https://github.com/ddavid07/UniMovil/commit/741c34106378da5075318be5cada36284ddd323c), con Node 26.13.1 y npm 11.20.0. Pasaron 230 pruebas de 44 suites. La medición abarca los 81 archivos TypeScript de `apps/mobile/src`, incluidos los que no cargó ninguna prueba, salvo archivos de pruebas y declaraciones de tipos. No incluye API, administración ni el recorrido de navegador.

| Métrica de Jest   | Ejecutadas | Total | Cobertura |
| ----------------- | ---------: | ----: | --------: |
| Líneas            |       2247 |  3010 |   74,65 % |
| Sentencias        |       2417 |  3316 |   72,88 % |
| Ramas de decisión |       1977 |  2750 |   71,89 % |
| Funciones         |        648 |   951 |   68,13 % |

El [desglose por archivo](attachments/mobile-coverage.csv) muestra dónde conviene ampliar las pruebas. `AuthProvider.tsx` registra 0 de 98 líneas en esta ejecución y `CampusMap.tsx` registra 51 de 87. Sería útil probar la recuperación de sesión y los cambios de estado del mapa de forma aislada, además de mantener los recorridos de usuario.

Para repetir la medición en una copia limpia, instalar con `npm ci` y ejecutar desde la raíz en PowerShell o Bash.

```sh
node node_modules/jest/bin/jest.js --ci --runInBand --coverage --coverageDirectory=tmp/delivery-metrics --coverageReporters=json-summary --coverageReporters=text-summary '--collectCoverageFrom=apps/mobile/src/**/*.{ts,tsx}' '--collectCoverageFrom=!apps/mobile/src/**/*.test.{ts,tsx}' '--collectCoverageFrom=!apps/mobile/src/**/*.d.ts'
```

## 10. Uso de IA generativa

El Product Owner declaró que los cinco integrantes usaron IA en código y documentación. Se identificaron ChatGPT, Codex, GitHub Copilot y Google Antigravity (empleado de forma trazable en los Sprints 13 y 14 para las entregas [#128](https://github.com/ddavid07/UniMovil/pull/128) y [#140](https://github.com/ddavid07/UniMovil/pull/140)). El historial conserva cambios de interfaces, contratos, migraciones, scripts y pruebas, sin atribución porcentual línea por línea.

El capítulo [Uso de IA generativa](ai-usage.md) combina cuatro diálogos didácticos simulados (importación GTFS, foco del mapa web, teclado y criterios de cierre) con dos sesiones reales registradas en Antigravity durante los Sprints 13 y 14 (implementación de `/help` y notas de versión `0.1.0`, migración AA de pantallas secundarias, pruebas al `200 %` y resolución de parches de Expo SDK 58 en CI), diferenciando claramente los ejemplos simulados de las conversaciones reales y enlazando las medidas ante RG-10.

## 11. Contribuciones por integrante

Se cuentan las PR del equipo fusionadas directamente en `main` hasta el 18/12/2026, con corte en la #148. El [índice con fecha, título y autor](pull-requests.md) detalla las 77 PR y separa las tres de Dependabot. Una sola PR puede agrupar múltiples commits atómicos (por ejemplo, `#140` conserva 16 commits al integrarse mediante merge commit, frente a propuestas de un único cambio o squash) o trabajo compartido, por lo que el número de PR mide entregas abiertas en GitHub y no volumen de commits, horas ni calidad individual.

| Integrante          |  PR | Trabajo documentado y ejemplos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | --: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daniel David        |  23 | Product Owner y Developer. Reconstruyó la línea base y ordenó el trabajo de producto; refinó incidencias, catálogo y transporte; participó como jefe de revisión en la RTF al Grupo 2 y como revisado ante el Grupo 6; en los dos últimos Sprints separó la aceptación del incremento de los criterios de accesibilidad pendientes y preparó la entrega académica. [#50](https://github.com/ddavid07/UniMovil/pull/50), [#65](https://github.com/ddavid07/UniMovil/pull/65), [#85](https://github.com/ddavid07/UniMovil/pull/85), [#96](https://github.com/ddavid07/UniMovil/pull/96), [#134](https://github.com/ddavid07/UniMovil/pull/134), [#135](https://github.com/ddavid07/UniMovil/pull/135), [#143](https://github.com/ddavid07/UniMovil/pull/143), [#144](https://github.com/ddavid07/UniMovil/pull/144), [#145](https://github.com/ddavid07/UniMovil/pull/145), [#146](https://github.com/ddavid07/UniMovil/pull/146).                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Naoufal Kebli       |  22 | Scrum Master y Developer. Numeró criterios y aplicó INVEST para relacionar requisitos, pruebas y demostración; participó como revisor en la RTF al Grupo 1 y como revisado ante el Grupo 7; amplió el registro de riesgos, corrigió la exposición de notas internas en incidencias propias con su regresión, creó los componentes visuales compartidos y realizó la auditoría documental. [#59](https://github.com/ddavid07/UniMovil/pull/59), [#60](https://github.com/ddavid07/UniMovil/pull/60), [#62](https://github.com/ddavid07/UniMovil/pull/62), [#63](https://github.com/ddavid07/UniMovil/pull/63), [#64](https://github.com/ddavid07/UniMovil/pull/64), [#69](https://github.com/ddavid07/UniMovil/pull/69), [#71](https://github.com/ddavid07/UniMovil/pull/71), [#73](https://github.com/ddavid07/UniMovil/pull/73), [#93](https://github.com/ddavid07/UniMovil/pull/93), [#126](https://github.com/ddavid07/UniMovil/pull/126), [#147](https://github.com/ddavid07/UniMovil/pull/147).                                                                                                                                                                                                                                                                                                                                                            |
| Pedro Cespón        |  19 | Developer. Trabajó en validación del sistema, gestión de incidencias, avisos y correcciones de la RTF del Grupo 6 (donde participó como revisado, además de actuar como revisor del Grupo 2). Implementó cambios de catálogo en API y administración, importación GTFS con su panel, builds reproducibles y matriz web; en el Sprint 14 separó cambios de mapa, pantallas y administración, corrigió teclado/foco y consolidó evidencia y cobertura de entrega. [#41](https://github.com/ddavid07/UniMovil/pull/41), [#66](https://github.com/ddavid07/UniMovil/pull/66), [#75](https://github.com/ddavid07/UniMovil/pull/75), [#86](https://github.com/ddavid07/UniMovil/pull/86), [#87](https://github.com/ddavid07/UniMovil/pull/87), [#91](https://github.com/ddavid07/UniMovil/pull/91), [#97](https://github.com/ddavid07/UniMovil/pull/97), [#98](https://github.com/ddavid07/UniMovil/pull/98), [#117](https://github.com/ddavid07/UniMovil/pull/117), [#121](https://github.com/ddavid07/UniMovil/pull/121), [#129](https://github.com/ddavid07/UniMovil/pull/129), [#130](https://github.com/ddavid07/UniMovil/pull/130), [#131](https://github.com/ddavid07/UniMovil/pull/131), [#133](https://github.com/ddavid07/UniMovil/pull/133), [#142](https://github.com/ddavid07/UniMovil/pull/142), [#148](https://github.com/ddavid07/UniMovil/pull/148). |
| Pablo Palacios Rico |   5 | Developer (21 commits integrados en `main`). Implementó la consulta pública de avisos (`HU-016`, `HU-058`), la batería de pruebas UI/web del catálogo y accesibilidad del Sprint 10 y la visualización de vigencia/origen GTFS en cliente. En el Sprint 13 desarrolló el centro de ayuda `/help`, `version-info`, pruebas de conservación de datos en actualización y notas de versión `0.1.0`; en el Sprint 14 migró pantallas secundarias (`/help`, `/reset-password`, `/auth/callback`, `IncidentFollowUp`) a primitivos y tokens AA, eliminó hex residuales, automatizó la auditoría `>= 12 px`, añadió pruebas web al `200 %` y alineó parches de Expo SDK 58 en CI. Participó como revisor en la RTF al Grupo 1 y como revisado ante el Grupo 7. [#78](https://github.com/ddavid07/UniMovil/pull/78), [#92](https://github.com/ddavid07/UniMovil/pull/92), [#99](https://github.com/ddavid07/UniMovil/pull/99), [#128](https://github.com/ddavid07/UniMovil/pull/128), [#140](https://github.com/ddavid07/UniMovil/pull/140).                                                                                                                                                                                                                                                                                                                             |
| Charlie Fox         |   8 | Developer. Desarrolló gestión de avisos y consulta de afecciones a rutas. Documentó los cierres de los Sprints 8 y 9, trabajó en rutas de autobús y pruebas de administración y accesibilidad. En el cierre mejoró el feedback de la interfaz y sincronizó los índices y la guía de demostración. [#44](https://github.com/ddavid07/UniMovil/pull/44), [#76](https://github.com/ddavid07/UniMovil/pull/76), [#77](https://github.com/ddavid07/UniMovil/pull/77), [#94](https://github.com/ddavid07/UniMovil/pull/94), [#100](https://github.com/ddavid07/UniMovil/pull/100), [#116](https://github.com/ddavid07/UniMovil/pull/116), [#136](https://github.com/ddavid07/UniMovil/pull/136), [#137](https://github.com/ddavid07/UniMovil/pull/137).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## 12. Licencia, datos y distribución

El código del proyecto se licencia bajo Apache-2.0. Los datos de OpenStreetMap se rigen por ODbL; los datos de EMT conservan la licencia y atribución descritas en fuentes. La marca y el logotipo institucional UCM no quedan relicenciados por Apache-2.0. Los detalles de origen y atribución constan en [recursos](../assets/README.md) y [fuentes de datos](../development/data-sources.md).

La [segunda edición de la entrega](https://github.com/ddavid07/UniMovil/releases/tag/entrega-final-2026-r2) conserva la versión de aplicación 0.1.0 e incorpora la revisión de la memoria, los anexos, la cobertura por archivo y las RTF realizadas a los Grupos 1 y 2. GitHub ofrece los archivos fuente asociados a la etiqueta. La [primera edición](https://github.com/ddavid07/UniMovil/releases/tag/v0.1.0) permanece disponible.

## 13. Conclusión y estado de entrega

La entrega deja trazables el problema de producto, historias y backlog, decisiones técnicas, planes y cierres de Sprint, riesgos, pruebas, RTF, uso de IA y contribuciones. Los registros distinguen código integrado, pruebas ejecutadas, aceptación de producto y reuniones con acta; no se presentan como equivalentes.

La documentación pendiente de recuperar se reduce a la hoja firmada del acta recibida del Grupo 7 y, si existen, a los registros originales de eventos Scrum y estimaciones. El anexo de IA combina cuatro casos didácticos simulados con dos sesiones reales registradas en Antigravity durante los Sprints 13 y 14. Antes de cualquier piloto real quedan decisiones operativas y de datos, actualizaciones de dependencias y verificaciones manuales de plataforma. El estado y las acciones se conservan en el [Product Backlog](../backlog/product-backlog.md), el [Plan de Riesgos](../risks/risk-management-plan.md) y las excepciones de los Sprints correspondientes.
