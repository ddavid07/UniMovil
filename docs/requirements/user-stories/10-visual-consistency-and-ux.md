# Historias de usuario: coherencia visual y experiencia de usuario

## HU-100 — Utilizar una interfaz visualmente coherente y clara

- **Prioridad:** Media (orden 54 del Product Backlog)
- **Estado:** Aprobada y refinada por el Product Owner el 16/12/2026 para el Sprint 14. La implementación de los cortes 14.1–14.4 está integrada en `main` mediante las PR #126, #127 y #129–#131; la aceptación final del incremento queda pendiente de la validación recogida en el plan del Sprint.
- **Historia:** Como persona usuaria de UniMovil (pública, registrada o gestora), quiero interactuar con una interfaz visualmente coherente, limpia y legible en el cliente móvil, el cliente web y el panel administrativo, para orientarme y completar mis tareas con menor carga visual manteniendo la identidad universitaria.
- **Criterios de aceptación:**
  - **HU-100.1** Cliente móvil/web y panel administrativo comparten paleta AA, escala tipográfica (`>= 12 px`), espaciado, radios y elevaciones definidos en la [guía de tokens de diseño y criterios visuales AA](../../development/ui-design-tokens.md), reservando el granate institucional para identidad y acentos y el rojo de peligro para errores o acciones destructivas reales.
  - **HU-100.2** La vista cartográfica muestra el perímetro del campus con relleno atenuado (`fillOpacity` en el rango `0,03–0,04`) y contorno granate perceptible, mantiene paridad cromática de ruta peatonal y formas/símbolos distintos entre lugares, paradas, incidencias y avisos en web y nativo, expone desde la ficha del lugar seleccionado el acceso para iniciar ruta ya definido en `HU-014.4` y conserva visible la atribución OpenStreetMap conforme a `ADR-0007`.
  - **HU-100.3** Los banners de estado (carga, error, vacío, caducidad y falta de conexión) aplican diferenciación visual semántica (borde lateral, fondo y etiqueta de estado) y botón explícito de reintento cuando proceda sin alterar los contratos de error existentes.
  - **HU-100.4** Las pantallas secundarias públicas (Cuenta, Preferencias, Incidencias y Avisos) comparten barra superior de retorno al campus, contenedor centrado adaptable con `maxWidth` y los primitivos base de la guía de tokens (`SurfaceCard`, `ActionButton`, `FilterChip`) sin usar alturas fijas que recorten el texto al `200 %` ni perder funcionalidad.
  - **HU-100.5** El panel administrativo (`apps/admin`) aplica variables CSS alineadas con la paleta AA, bordes de control `>= 3:1` y navegación con estado activo identificado mediante indicador visual no únicamente cromático, manteniendo las restricciones de rol y la operabilidad por teclado.
- **Reglas y dependencias:** No sustituye los criterios obligatorios de accesibilidad WCAG 2.2 AA de `HU-095`, que se validan de forma independiente; reutiliza el flujo de inicio de ruta desde la ficha del lugar especificado en `HU-014.4` (`02-campus-map-search-and-places.md`) sin duplicar lógica de enrutado; respeta [ADR-0007](../../adr/0007-development-basemap-provider.md) (teselas OSM sin caché offline) y [ADR-0011](../../adr/0011-public-web-client-and-map-renderer.md); no modifica lógica de negocio ni contratos del API; su orden y selección se registran en el Product Backlog y en el plan del Sprint 14.

**Análisis INVEST:**

- **I · Independiente.** Puede planificarse y validarse sobre la capa de presentación tras completar o estabilizar el alcance funcional de Sprint 13, sin bloquear historias funcionales previas ni depender de cambios de servidor.
- **N · Negociable.** La densidad visual, la jerarquía exacta de cada pantalla y el orden de los cortes por superficie pueden ajustarse con el Product Owner y el equipo durante el refinamiento.
- **V · Valiosa.** Mejora la legibilidad, reduce la fatiga visual en tareas cotidianas (buscar lugares, planificar rutas, revisar avisos o moderar incidencias) y unifica la identidad del producto en todas sus pantallas.
- **E · Estimable.** Los archivos afectados, la [guía de tokens de diseño y criterios visuales AA](../../development/ui-design-tokens.md) y el reparto en cuatro PRs pequeñas por superficie acotan con precisión el esfuerzo técnico.
- **S · Pequeña.** Se limita a tokens, primitivos ligeros y pulido de interfaz sin reestructurar navegación ni dominio, por lo que es abordable dentro de un único Sprint ligero o dividida por superficies si el PO lo prefiere.
- **T · Comprobable.** Se verifica mediante comprobaciones de contraste AA, `test:ci`, `admin:test`, `export:web` y `test:web` (incluidos reflow a `320 px`, ampliación al `200 %`, recorrido por teclado y conservación de `testID` y roles accesibles).
