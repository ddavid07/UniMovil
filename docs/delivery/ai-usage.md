# Uso de IA generativa

## Alcance declarado

El Product Owner comunicó el 18/12/2026 que los cinco integrantes del equipo emplearon activamente herramientas de IA generativa para trabajar tanto en el código como en la gestión y redacción de la documentación. La declaración se registra aquí para completar la memoria de la asignatura. Los commits y las pull requests conservan el resultado integrado, pero no etiquetan qué líneas fueron escritas por una persona, sugeridas por una herramienta o generadas mediante una conversación concreta.

## Herramientas identificables

- **ChatGPT/Codex:** herramienta de asistencia utilizada en las conversaciones conservadas con el Product Owner para análisis del repositorio, refinamiento de historias, planificación, implementación, pruebas y documentación.
- **GitHub Copilot coding agent:** aparece identificado como `copilot-swe-agent[bot]` en commits y pull requests del repositorio.
- **Otras herramientas, modelos y versiones:** el historial conservado no contiene un inventario completo por integrante. No se atribuye a todos los miembros el uso de una herramienta concreta ni se inventan números de versión.

## Usos observados o declarados

La asistencia abarcó, según la declaración del equipo y el historial de trabajo, las siguientes actividades:

- analizar historias, criterios de aceptación, dependencias y decisiones técnicas;
- preparar y refinar planes de Sprint y cortes de implementación;
- proponer, generar y corregir código, interfaces, contratos, migraciones y scripts;
- diseñar y ampliar pruebas unitarias, integración y navegador, y analizar fallos de CI;
- actualizar ADR, backlog, trazabilidad, riesgos, notas de versión y memoria del proyecto;
- revisar consistencia entre código, documentación y criterios de aceptación.

Las PR identifican los cambios integrados y su autor de GitHub, no un porcentaje de contenido generado con IA. En consecuencia, las áreas de `apps/mobile`, `apps/api`, `apps/admin`, `packages/contracts`, `scripts`, las pruebas y `docs/` describen el alcance del trabajo asistido del equipo, pero no una atribución línea por línea.

## Ejemplos de instrucciones y refinamiento de prompts

Los siguientes fragmentos proceden de instrucciones del Product Owner y los integrantes del equipo registradas en conversaciones. Se han normalizado tildes y erratas para facilitar la lectura; son ejemplos representativos, no transcripciones completas ni un inventario de prompts de los cinco integrantes.

1. «manteniendo siempre la documentación al día, completamente actualizada sin falta» se convirtió en una condición transversal para el trabajo de cada Sprint: actualizar historias, backlog, planes, matriz de pruebas y memoria junto al cambio que afectara a cada artefacto.
2. «Antes de hacer los cambios al backlog dime qué vas a hacer exactamente y cómo quedaría el backlog con la estructura nueva» llevó a presentar primero la propuesta de organización y contenido para que el Product Owner pudiera valorarla antes de editar el documento.
3. «La documentación tiene que ir acorde al código, entonces se va actualizando cuando sea necesario» se convirtió en una pauta para actualizar los documentos afectados junto con los cambios de implementación y mantenerlos coherentes con el estado del proyecto.
4. La instrucción final añadió reconstrucción de historia, entrega académica, Release GitHub, uso de IA y contribuciones individuales, y pidió que no se afirmaran ceremonias, estimaciones ni responsabilidades sin evidencia.

El patrón seguido fue aportar contexto y resultado esperado, pedir primero refinamiento cuando una decisión de producto seguía abierta, confirmar la decisión, y después acotar implementación, documentación, pruebas y publicación. Las restricciones sobre validación nativa, secretos, GitHub y método de fusión se fueron precisando explícitamente en las conversaciones.

## Supervisión humana y límites de evidencia

Las personas integrantes del equipo conservaron la responsabilidad sobre requisitos, prioridad, decisiones aceptadas, cambios enviados, resultados de CI y publicación. El uso de asistentes no sustituye la comprobación de criterios ni autoriza a presentar como celebradas reuniones que no ocurrieron. La evidencia concreta de pruebas se enlaza desde cada Sprint y desde la [matriz de trazabilidad](../validation/traceability.md).

No se conservan exportaciones completas de las conversaciones de cada integrante, prompts por archivo, identificadores de modelo ni un registro que vincule un fragmento generado a su revisión individual. Por ello, este informe describe el uso de forma agregada y cita ejemplos del historial disponible; no atribuye la autoría de código específico a una persona o modelo sin evidencia.

El riesgo RG-10 —integrar código o documentación asistidos por IA sin comprenderlos o verificarlos— permanece abierto en el [Plan de Riesgos](../risks/risk-management-plan.md). La existencia de pruebas y CI reduce riesgos concretos, pero no demuestra por sí sola comprensión individual completa.
