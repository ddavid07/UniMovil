# Validación y trazabilidad

Este directorio reúne la trazabilidad entre requisitos (`HU-XXX` y criterios `HU-XXX.n`), decisiones técnicas (`ADR`), incrementos de Sprint y las pruebas automatizadas o manuales registradas en el repositorio.

## Contenido

- [Matriz de trazabilidad](traceability.md): relación de las 69 historias de usuario (354 criterios) con sus pruebas reales en Jest, API (`tsx --test`), administración (`tsx --test`), integración con Supabase local, smoke web en Chromium y límites vigentes.
- [Resumen de pruebas y guía de demo RTF](testing-and-rtf-demo.md): batería reproducible del monorepo y recorrido paso a paso (`Modo A` y `Modo B`) para los Sprints 1–11 y el corte backend integrado del Sprint 12.

## Referencias

- [Product Backlog](../backlog/product-backlog.md): orden, prioridad y estado funcional de cada historia.
- [Historias de usuario](../requirements/user-stories/README.md): fichas completas con identificadores `HU-XXX.n` y análisis INVEST.
- [Planes y resultados de Sprint](../iterations/README.md): índice general de los Sprints cerrados (1–11), el Sprint 12 en curso y el plan futuro del Sprint 13.
- [Definición de Terminado](../methodology/definition-of-done.md): criterios transversales aplicables antes de declarar una entrega terminada.
