# Uso de IA generativa en UniMovil

## Herramientas, tareas y límites de la evidencia

El 18/12/2026 el Product Owner comunicó que los cinco integrantes usaron IA generativa en desarrollo y gestión documental. El equipo utilizó ChatGPT y Codex para analizar requisitos, planificar entregas, proponer cambios, diseñar pruebas y depurar fallos de integración. El historial identifica también al agente de GitHub Copilot (`copilot-swe-agent[bot]`). Asimismo, se empleó Google Antigravity en los Sprints 13 y 14 (`@pablopr06`) para contrastar criterios pendientes del repositorio, implementar el centro de ayuda `/help` y las notas de versión `0.1.0` ([PR #128](https://github.com/ddavid07/UniMovil/pull/128)), migrar pantallas secundarias a tokens y primitivos AA, añadir auditorías tipográficas `>= 12 px` y pruebas web de escalado al `200 %`, y corregir desajustes de parches de Expo SDK 58 en integración continua ([PR #140](https://github.com/ddavid07/UniMovil/pull/140)).

La asistencia en código abarcó interfaces, contratos, migraciones, scripts y pruebas. En la gestión se aplicó al refinamiento de historias, la planificación de incrementos y la revisión cruzada de ADR, riesgos, backlog y documentación. Las PR permiten reconstruir el resultado integrado. La procedencia exacta de cada fragmento, los modelos y sus versiones por persona quedaron sin registrar.

**Cómo leer los casos.** Los casos 1 a 4 son ejemplos didácticos redactados con asistencia de IA para esta memoria (tanto sus instrucciones como sus respuestas son simuladas y separan la técnica de refinamiento de la evidencia real enlazada). Los casos 5 y 6 recogen sesiones reales registradas con Google Antigravity durante los Sprints 13 y 14, con un resumen de las peticiones, su refinamiento, los archivos modificados y la verificación en CI. Se omiten las transcripciones originales.

## Caso 1 · Un horario nuevo que no debe invalidar el anterior

**Petición inicial**

> Trabaja sobre la importación GTFS de EMT en UniMovil. Lee el contrato de transporte, las migraciones y el plan del Sprint 11. Una persona administradora intenta sustituir el horario publicado y el fichero nuevo contiene una referencia a una parada inexistente. Describe qué debería ver cada rol antes, durante y después del intento. Separa la validación del fichero de la decisión de publicarlo. Propón el cambio mínimo que mantenga disponibles las consultas del cliente público.

**Respuesta simulada**

> Cargaría el lote en un área temporal. Si falla la relación entre el viaje y la parada, devolvería un diagnóstico al panel y mantendría la versión pública anterior. Si el lote es válido, publicaría el conjunto en una única transacción.

**Refinamiento**

> Convierte la propuesta en pruebas con datos sintéticos. Parte de un horario A consultable y de un candidato B. Cubre una referencia rota, un fallo después de la primera escritura y una publicación válida. Especifica qué respuesta pública y qué estado del panel comprobarías en cada caso. Explica cómo detectar una mezcla de A y B aunque la API responda con éxito. Conserva los permisos y el contrato existentes.

**Respuesta simulada**

> Usaría paradas y horas distintas en A y B. Tras cada fallo consultaría la línea y los viajes, comprobaría que ambos siguen perteneciendo a A y que el panel informa del rechazo. Tras el éxito, ambas consultas deben corresponder a B. Un código HTTP correcto por sí solo dejaría pasar una publicación parcial.

**Qué aporta el segundo turno.** La condición de éxito pasa a ser observable desde dos clientes. El caso obliga a razonar sobre la integridad del horario ante un fallo intermedio.

**Evidencia real.** La [PR #97](https://github.com/ddavid07/UniMovil/pull/97) desarrolla validación, preparación temporal y publicación atómica. La [#98](https://github.com/ddavid07/UniMovil/pull/98) conecta el panel. El [Sprint 11](../iterations/sprint-11/README.md) delimita las comprobaciones realizadas.

## Caso 2 · Un marcador que se desplaza al pulsarlo

**Petición inicial**

> En la pantalla de avisos del cliente web, Chromium a 320 × 640 falla de forma intermitente al seleccionar un marcador. Revisa el componente Leaflet y el recorrido de navegador. Distingue tres causas posibles, una relacionada con la cámara, otra con el foco y otra con los datos del aviso. Para cada hipótesis, indica qué medir entre la pulsación y la liberación del botón. Conserva el clic de usuario y las comprobaciones de URL y detalle. Utiliza respuestas locales controladas.

**Respuesta simulada**

> Mediría el rectángulo del marcador y el desplazamiento del documento, registraría el elemento enfocado y comprobaría si el identificador de aviso continúa presente. Si el mapa conserva el centro pero cambia la posición del documento al ganar foco, investigaría el desplazamiento del navegador.

**Refinamiento**

> Supón que el aviso sigue en el DOM y que el salto coincide con el foco. Propón un cambio localizado que conserve el foco accesible. Evita clics forzados, esperas fijas y reintentos que oculten el fallo. Diseña dos verificaciones distintas, una para conservar la cámara al actualizar la selección y otra para reproducir el gesto completo en una ventana estrecha.

**Respuesta simulada**

> Probaría el enfoque con `preventScroll`. En el componente comprobaría que una nueva renderización mantiene la cámara seleccionada. En Playwright pulsaría el marcador después de que termine de centrarse y comprobaría la navegación y el contenido. Repetiría el recorrido en las mismas condiciones antes de ampliar la matriz.

**Qué aporta el segundo turno.** Se conserva la interacción que reveló el defecto y se separa la estabilidad del componente del comportamiento real del navegador.

**Evidencia real.** La [verificación de la PR #133](../iterations/sprint-14/verification.md) registra 4 fallos en 18 intentos y 18 aciertos en 18 tras la corrección. Véanse el [mapa web](../../apps/mobile/src/features/campus/map/LeafletCampusMap.web.tsx) y su [prueba de regresión](../../apps/mobile/src/features/campus/map/LeafletCampusMap.web.test.tsx).

## Caso 3 · Usar el teclado sin activar dos veces un control

**Petición inicial**

> Revisa la navegación por teclado de los controles compartidos del cliente web de UniMovil. Compara un enlace nativo, un enlace construido con Pressable y un grupo de opciones con una alternativa deshabilitada. Prepara una tabla de tecla, foco final, selección y número de activaciones. Respeta los roles accesibles, nombres y testID actuales. Señala en qué casos debe actuar el navegador sin intervención del código compartido.

**Respuesta simulada**

> El enlace nativo ya gestiona Intro. Para el enlace representado por un div con rol de enlace comprobaría una sola activación. En el grupo, la flecha debería mover el foco y la selección hasta la siguiente opción habilitada.

**Refinamiento**

> Añade los casos que podrían pasar inadvertidos en una demostración con ratón. Incluye repetición de tecla, composición de texto, eventos ya gestionados, una opción deshabilitada entre dos válidas y el paso desde la última a la primera. Separa las aserciones del manejador de las que requieren observar el foco en el navegador. Explica qué parte seguiría pendiente en Android e iOS.

**Respuesta simulada**

> En pruebas aisladas comprobaría qué eventos se ignoran y cuántos clics se emiten. En el navegador recorrería el grupo en ambos sentidos y comprobaría el foco visible, el nombre accesible y la selección. Para móvil documentaría un recorrido independiente con TalkBack y VoiceOver en dispositivos físicos.

**Qué aporta el segundo turno.** Añade casos negativos, permite detectar dobles activaciones y evita extrapolar la prueba de teclado web al lector de pantalla nativo.

**Evidencia real.** El [manejador web](../../apps/mobile/src/shared/ui/pressableKeys.web.ts) distingue elementos, roles y teclas. La [PR #133](https://github.com/ddavid07/UniMovil/pull/133) registra la corrección de teclado. Los casos propuestos para ampliar la cobertura son ejemplos de diseño.

## Caso 4 · Decidir qué puede cerrarse al final de un Sprint

**Petición inicial**

> Prepara una propuesta para el Product Owner a partir del Sprint 14. Cruza HU-095.4, HU-100.2 y la tarea T8 con el plan, los resultados de CI y las pruebas manuales que tengan registro. Devuelve para cada elemento el comportamiento esperado, la evidencia disponible, la plataforma y la decisión que sigue en manos del equipo. Si falta un resultado, explica qué observación resolvería la duda.

**Respuesta simulada**

> Separaría la navegación web, el arranque en simulador y el recorrido con lector de pantalla. El arranque acredita que la aplicación se abre. Para valorar el mapa falta observar si una persona puede identificar y seleccionar un lugar sin depender de la representación visual.

**Refinamiento**

> Redacta dos salidas a partir de esa distinción. La primera debe permitir actualizar el Product Backlog sin cerrar un criterio pendiente. La segunda debe guiar una comprobación física y recoger dispositivo, versión, tecnología de apoyo, pasos y resultado. Enlaza la decisión del Product Owner solo si existe. Deja vacías las observaciones que requieran una sesión real y evita atribuir acuerdos a una retrospectiva sin acta.

**Respuesta simulada**

> Mantendría T8 parcial y vincularía los dos criterios al recorrido pendiente. Para la comprobación propondría buscar un edificio, recorrer resultados, seleccionar uno y regresar al listado. Se registrarían la locución, el orden del foco y cualquier bloqueo en cada dispositivo. La decisión de producto se documentaría por separado.

**Qué aporta el segundo turno.** Distribuye la información entre planificación y verificación, con un responsable humano para aceptar el incremento y un procedimiento que otro integrante puede ejecutar.

**Evidencia real.** La [PR #143](https://github.com/ddavid07/UniMovil/pull/143) recoge la aceptación con excepciones. El [plan del Sprint 14](../iterations/sprint-14/README.md) conserva la tarea parcial y los límites de la evidencia.

## Caso 5 · Centro de ayuda, notas de versión y exclusión de `.gitignore` en Antigravity (sesión real, Sprint 13)

**Herramienta:** Google Antigravity (`@pablopr06`).

**Petición inicial**

El equipo solicitó comparar los planes de los Sprints 12 y 13 con la versión integrada y localizar el trabajo técnico pendiente.

**Respuesta y contraste del agente**

> El asistente actualizó `main`, cruzó los planes de los Sprints 12 y 13 con el código integrado y confirmó que el Sprint 12 estaba cerrado y que en el Sprint 13 faltaba únicamente el bloque de `HU-096` (pantalla pública `/help`, versión visible y orientación honesta sin canal institucional ficticio) y `HU-098` (notas de versión `0.1.0` vinculadas al artefacto y prueba de conservación de datos en actualización).

**Refinamiento**

Tras el diagnóstico, pidió completar la ayuda y las notas de versión dentro del alcance del Sprint 13.

**Resolución técnica y validación**

> Durante la implementación, al verificar `git status`, se detectó que la regla `release/` de `.gitignore` ocultaba el directorio `apps/mobile/src/shared/release/`. En lugar de debilitar `.gitignore`, se renombró el módulo a `apps/mobile/src/shared/version-info/`, manteniendo intactas las exclusiones de artefactos de compilación. Se añadieron `HelpScreen.tsx`, la ruta `/help`, pruebas unitarias de componente y versión (`HelpScreen.test.tsx`, `release.test.ts`), la prueba de conservación de datos en migración (`apps/api/test/upgrade-migration.spec.ts`), el recorrido web de `/help` y `docs/development/release-notes.md`. Se validó localmente con Jest, `api:test`, `test:web` y los checks de CI antes de fusionar la [PR #128](https://github.com/ddavid07/UniMovil/pull/128).

## Caso 6 · Pantallas secundarias AA, escalado al 200 % y depuración de CI en Antigravity (sesión real, Sprint 14)

**Herramienta:** Google Antigravity (`@pablopr06`).

**Petición inicial y acotación de alcance**

La consulta pasó de una revisión general de los Sprints a una lista de cambios técnicos para el cierre, separada de las ceremonias sin acta.

**Respuesta y refinamiento**

> El asistente auditó `docs/iterations/sprint-14/README.md` frente al código de `main` e identificó las brechas técnicas pendientes en `T6` y `T8`: cuatro pantallas/componentes secundarios (`HelpScreen.tsx`, `ResetPasswordScreen.tsx`, `AuthCallbackScreen.tsx`, `IncidentFollowUp.tsx`) aún no usaban `ScreenShell`, `SurfaceCard`, `ActionButton` ni tokens AA; quedaban colores hexadecimales literales fuera de `theme.ts`; faltaba automatizar la auditoría del suelo tipográfico `>= 12 px` (`HU-100.1`) y el smoke test al `200 %` en `/help` y `/reset-password`. Ante la pregunta expresa sobre la Sprint Review, se confirmó que los commits no incluían actas de ceremonias no celebradas para respetar la trazabilidad real del repositorio.

**Segundo refinamiento tras fallo de integración continua**

> Al abrir la PR, GitHub Actions falló en `CI / Quality, platform bundles and web smoke test` y en los builds nativos. El integrante adjuntó una captura de la ejecución fallida y solicitó un diagnóstico. El asistente inspeccionó los logs de la ejecución remota, diagnosticó que `npm run check:expo` (`expo install --check`) rechazaba cuatro parches recién publicados de Expo SDK 58 (`expo ~58.1.4`, `expo-notifications ~58.1.12`, `expo-router ~58.1.1`, `react-native-worklets 0.13.3`) y aplicó `npm exec --workspace=@unimovil/mobile -- expo install --fix` actualizando `apps/mobile/package.json` y `package-lock.json`.

**Validación y evidencia real**

> Tras separar la auditoría estática del sistema de archivos en `scripts/test/design-tokens.spec.mjs` (para respetar `types: []` en `apps/mobile/tsconfig.json`) y añadir `accessible` en los contenedores `accessibilityRole="alert"`, pasaron las 230 pruebas Jest (44 suites), las 14 pruebas de scripts, la matriz web Chromium/Firefox/WebKit con ampliación al `200 %` y los builds limpios Android/iOS en GitHub Actions, integrándose en `main` mediante la [PR #140](https://github.com/ddavid07/UniMovil/pull/140) (`dce6df8`).

## Supervisión y aprendizaje

El equipo mantuvo la responsabilidad sobre prioridad, aceptación e integración. Ante el [riesgo RG-10](../risks/risk-management-plan.md), una revisión útil exige explicar qué cambia, qué condición se conserva y qué prueba fallaría si la propuesta fuera incorrecta. Para el horario, esa condición es la publicación coherente del lote. Para el mapa, el clic real debe seguir llegando al marcador. Para la planificación, cada afirmación de cierre requiere una evidencia y una decisión identificables.

En futuras iteraciones conviene registrar junto a cada PR la herramienta, la finalidad de la consulta, el cambio aceptado o descartado y la comprobación humana realizada, omitiendo secretos, datos personales y conversaciones privadas.
