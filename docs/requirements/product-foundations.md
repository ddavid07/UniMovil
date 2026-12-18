# Fundamentos del producto

## 1. Propósito

UniMovil facilita la orientación y los desplazamientos por el Campus de Moncloa de la Universidad Complutense de Madrid. Reúne información de lugares, mapas, rutas, transporte, recursos de movilidad e incidencias con su procedencia y límites conocidos.

El producto se dirige tanto a personas que conocen el campus como a quienes lo visitan por primera vez. La consulta pública de mapa y lugares no requiere registrarse ni conceder permiso de ubicación.

## 2. Alcance geográfico

- Campus de Moncloa de la UCM y su cobertura cartográfica aproximada.
- Lugares, accesos y recursos incluidos en el catálogo local vigente.
- Red peatonal y paradas de EMT que cubren el campus cuando la fuente permite representarlas.
- Los desplazamientos a otros campus, la movilidad académica y la navegación en interiores no forman parte del alcance actual.

El polígono de cobertura procede de OpenStreetMap y no certifica lindes oficiales, catastrales ni de propiedad de la Universidad. La procedencia y la fecha de los datos se describen en [Fuentes de datos y atribuciones](../development/data-sources.md).

## 3. Usuarios y roles de producto

### Público

Puede consultar mapa, lugares, búsqueda, rutas disponibles y transporte público sin iniciar sesión. La ubicación del dispositivo es opcional y solo se consulta tras una acción expresa.

### Usuario registrado

Puede gestionar su cuenta, consultar y borrar sus datos y guardar favoritos privados. Los Sprints 6–7 amplían el alcance con el envío e historial privado de incidencias, y el Sprint 12 incorpora preferencias de movilidad, idioma y presentación, rutas guardadas, historial reciente con `opt-out`, enlaces compartidos `v=1` sin PII y buzón privado de notificaciones. La relación opcional con la UCM es un dato de perfil y no concede permisos de gestión.

### Gestor

Puede revisar y moderar incidencias, gestionar avisos oficiales, mantener el catálogo de lugares/categorías, recursos de accesibilidad, salud de datos y transporte/importación GTFS mediante la aplicación administrativa `apps/admin` (Sprints 8–11). La autorización se valida en el servidor y la operación institucional en producción sigue fuera de este entorno local.

### Administrador

Además de las capacidades de gestión, administra cuentas y roles (`user`/`manager`/`admin` con protección atómica del último administrador activo) y consulta la auditoría inmutable en `apps/admin` (Sprints 8–11), protegido siempre por autorización de servidor. La configuración operativa de producción queda fuera del entorno local.

## 4. Principios del producto

- La información pública se puede consultar sin crear una cuenta.
- El uso de ubicación comienza tras una acción explícita; no hay seguimiento continuo.
- La aplicación conserva una alternativa textual cuando la información se presenta en un mapa.
- Los datos externos conservan fuente, licencia, fecha y ámbito cuando corresponda.
- Un dato desconocido no se presenta como confirmado, accesible, disponible o vigente.
- Las incidencias y sus evidencias son privadas por defecto; la publicación requiere revisión autorizada.
- La autorización se comprueba en el servidor, no solo ocultando controles en la interfaz.
- Los clientes públicos y la administración tienen propósitos y controles separados.
- Las dependencias externas se usan dentro de sus condiciones y límites documentados.
- La documentación de requisitos, arquitectura y datos se mantiene junto al código.

## 5. Plataformas

- **Android e iOS:** cliente móvil Expo/React Native con Expo Router y MapLibre React Native.
- **Navegador:** cliente público Expo Web/React Native Web con Leaflet en el mapa.
- **Administración:** aplicación separada en React y Vite (`apps/admin`), implementada e integrada en los Sprints 8–11 y pulida visualmente en el Sprint 14.

El producto se ofrece en Android, iOS y web. La matriz web automatizada cubre Chromium, Firefox y WebKit en `1280 × 800`, `390 × 844` y reflow `320 × 640` (`ADR-0024`), y CI ejecuta compilación Android y arranque en simulador iOS (`macos-latest`). Las excepciones históricas de validación nativa (Sprints 1–12) y los recorridos manuales pendientes en dispositivos físicos (TalkBack/VoiceOver de `HU-095.4`, inspección nativa de mapa de `HU-100.2` e instalación app-sobre-app de `HU-098.4`) constan en los planes de Sprint. La exportación del bundle JavaScript no sustituye un build ni una prueba física nativa.

## 6. Estado del producto y límites de operación

Los incrementos de los Sprints 1–14 están integrados en `main` (`PR #50` para Sprints 1–7 y cierre progresivo de Sprints 8–14 con aceptación del Product Owner y excepciones trazadas). Comprenden mapa y búsqueda, ubicación puntual y filtros, cliente web adaptable, rutas peatonales y transporte estático EMT, recursos de movilidad, cuentas, favoritos, incidencias, avisos oficiales, aplicación administrativa (`apps/admin`) con catálogo/accesibilidad/roles/GTFS/auditoría, personalización y buzón de notificaciones, resiliencia, accesibilidad AA, `/help` y pulido visual.

El desarrollo y las pruebas integradas utilizan Supabase local y datos sintéticos. No existe una instancia Supabase remota configurada, SMTP gestionado, canal institucional de soporte aprobado (`HU-096.3/.4`) ni un proceso institucional de moderación en producción. La consulta pública de incidencias se verifica con datos sintéticos; no representa reportes reales. Las limitaciones vigentes, criterios abiertos (`HU-024`, `HU-095.4`, `HU-096.3/.4`, `HU-097`, `HU-098.4`, `HU-100.2`) y trabajo futuro se mantienen en el [Product Backlog](../backlog/product-backlog.md) y el [índice de Iteraciones](../iterations/README.md).

## 7. Documentos relacionados

- [Catálogo funcional](functional-catalog.md)
- [Historias de usuario](user-stories/README.md)
- [Product Backlog](../backlog/product-backlog.md)
- [Metodología de trabajo](../methodology/README.md)
- [Planes de Sprint](../iterations/README.md)
- [Decisiones de arquitectura](../adr/README.md)
- [Fuentes de datos](../development/data-sources.md)
