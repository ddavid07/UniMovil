# ADR-0024: resiliencia, estados de error, accesibilidad verificable y preparación de versión

- **Estado:** Propuesta
- **Fecha:** 2026-12-13
- **Decisores:** Equipo UniMovil (pendiente de revisión y aceptación)
- **Relacionado con:** ADR-0002, ADR-0003, ADR-0006, ADR-0007, ADR-0010, ADR-0011, ADR-0015, ADR-0017, ADR-0021, ADR-0022 y ADR-0023

## Contexto

Tras el cierre de los Sprints 1–12 y el refinamiento del Product Owner registrado el 12/12/2026 (`#112`), el Sprint 13 consolida requisitos transversales acumulados (`HU-094`, `HU-095`, `HU-096` y `HU-098`) y prepara una versión candidata reproducible en navegador web, Android e iOS, sin autorizar despliegue remoto, envío a tiendas ni un canal de soporte no aprobado.

Aunque la aplicación ya integra mapa, rutas, transporte, accesibilidad de campus, incidencias, avisos, administración, personalización y buzón privado de notificaciones, `apps/api/src/main.ts` todavía no registra un filtro global normalizado de excepciones HTTP y las pantallas de cliente móvil, cliente web y `apps/admin/` necesitan criterios homogéneos de error frente a estado vacío y vigencia de datos, conservación de formularios con reintentos idempotentes, comprobación manual y automática bajo WCAG 2.2 AA, ayuda vinculada al artefacto real y verificación de actualización sin pérdida de datos.

## Decisión

- **Taxonomía unificada de errores, estados vacíos y respuestas API seguras (`HU-094`, `HU-090.5`):** definir el contrato compartido `packages/contracts/src/errors.ts` con `ApiErrorCategory` (`'network' | 'server' | 'permission' | 'validation' | 'not_found' | 'conflict' | 'expired' | 'rate_limit' | 'unknown'`) y el formato `{ code, category, message, retryable, requestId? }`. Un filtro global NestJS (`apps/api/src/common/http-exception.filter.ts`) registrado en `apps/api/src/main.ts` normalizará las excepciones manteniendo los códigos de negocio existentes (`409 CATEGORY_IN_USE`, `409 LAST_ADMIN_PROTECTED`, conflictos de revisión `expectedRevision`, etc.) y garantizando que nunca se expongan trazas (`stack`), consultas SQL, rutas internas, tokens, credenciales ni datos personales. En `apps/mobile/` (móvil y web) y `apps/admin/`:
  - distinguir explícitamente pérdida de conexión o tiempo de espera (`network`), indisponibilidad del servicio (`server`), rechazo de autorización (`permission`) y error de validación (`validation`);
  - tratar una consulta válida sin resultados como **estado vacío** (`empty`), nunca como un error;
  - comunicar la vigencia vencida o no declarada de una fuente como **estado del dato** (`expired` / `unknown`), nunca como fallo genérico de la aplicación;
  - redactar mensajes accionables sin afirmar una causa que el cliente no pueda confirmar y ofreciendo una acción pertinente.
- **Operación sin red, reintento seguro sin duplicados y conservación del formulario activo (`HU-094.3`, `HU-094.4`, `ADR-0007`):** respetar estrictamente [ADR-0007](0007-development-basemap-provider.md): la falta de red no habilita un mapa base offline ni permite precargar o descargar teselas de OpenStreetMap. `Modo A` cubre únicamente catálogo base local, grafo peatonal y snapshot GTFS empaquetado etiquetados con fecha y estado. Ante fallos recuperables, el flujo conserva los datos introducidos en el formulario activo y exige confirmación explícita antes de descartarlos. Solo se habilita el reintento en operaciones seguras y recuperables; en envíos con efectos laterales (como incidencias) se evita la creación de duplicados ante resultados inciertos reutilizando `Idempotency-Key` (ya admitida en CORS en `apps/api/src/main.ts`).
- **Accesibilidad verificable bajo WCAG 2.2 nivel AA y tecnologías de asistencia (`HU-095`, `ADR-0010`, `ADR-0011`):** en web, tomar **WCAG 2.2 nivel AA** como referencia de aceptación para las pantallas y flujos incluidos: contraste mínimo `4,5:1` en texto normal y `3:1` en texto grande (`18 pt` o `14 pt` en negrita) y componentes visuales; ampliación de texto al `200 %` y redistribución sin pérdida funcional ni desbordamiento a `320 px` CSS; navegación por teclado con foco visible no oculto por otros elementos y orden comprensible; controles con nombre, función y estado expuestos a tecnologías de asistencia; anuncios de mensajes dinámicos e información nunca dependiente solo del color. En móvil se comprobarán nombre, función, estado, orden de foco y ampliación de texto con TalkBack y VoiceOver. El mapa y las rutas mantendrán una alternativa textual operable sin presentar ninguna ruta como accesible sin atributos confirmados (`ADR-0017`). Se exige comprobación automática y recorrido manual por superficie afectada; una prueba automática aislada no acredita conformidad general.
- **Ayuda incluida en el artefacto, límite del canal de soporte y notas de versión (`HU-096`, `HU-098`):** implementar la ruta accesible `/help` (`apps/mobile/src/app/help.tsx`) respaldada por `apps/mobile/src/shared/release/`. La ayuda estará redactada en español (y traducida al idioma activo cuando esté disponible) y describirá únicamente funciones reales presentes en el artefacto: uso del mapa y búsqueda, límites de rutas y datos accesibles, envío y privacidad de incidencias, permisos opcionales y alcance de las notificaciones. Comunicará expresamente que el mapa base no funciona offline, que las llegadas de autobús no son en tiempo real, que no se certifican rutas accesibles sin datos confirmados y que las notificaciones no se entregan remotamente ni en segundo plano ([ADR-0023](0023-in-app-notifications-and-local-presentation.md)).
  - **Sin canal de soporte aprobado:** al no existir en la documentación un destino y responsable autorizados, no se publicarán direcciones personales, enlaces a GitHub ni formularios de soporte no aprobados, ni se prometerán tiempos de respuesta. Las preguntas frecuentes y la versión son entregables independientes, pero `HU-096.3` y `HU-096.4` permanecen abiertas hasta configurar un canal aprobado sin envío de credenciales.
  - **Versión y notas ligadas al artefacto (`HU-098`):** la versión visible se deriva de los metadatos de compilación (`expo.version` en `apps/mobile/app.json`, actualmente `0.1.0`) y no de una constante manual independiente. Las notas se incluyen empaquetadas con el artefacto sin depender de un endpoint remoto, enumeran solo cambios integrados y comprobados para cada versión y una compilación de desarrollo no se presenta como versión publicada. Para validar `HU-098.4`, las migraciones y actualizaciones deberán demostrar conservación de favoritos, preferencias e incidencias partiendo de datos previos en cada plataforma afectada.
- **Matriz de verificación y preparación de versión (`T7`–`T10`, `ADR-0006`):** mantener en `.github/workflows/ci.yml` las exportaciones web/Android/iOS, `test:web` en Chromium (`1280 × 800`, `390 × 844` y comprobación de reflow a `320 px` CSS), `test:local-supabase` y las pruebas de los workspaces. Distinguir las exportaciones JavaScript Hermes frente a builds limpios y ejecución nativa Android e iOS, requiriendo runner macOS/simulador o dejando constancia expresa de los criterios no cerrados si falta entorno nativo.

## Alternativas consideradas

- **Tratar errores de forma independiente en cada vista sin contrato común:** descartada porque mezcla errores reales con estados vacíos o fuentes caducadas, duplica lógica de mensajes y eleva el riesgo de exponer detalles internos.
- **Cachear teselas cartográficas para ofrecer mapa base offline:** descartada porque infringe la política de OpenStreetMap y lo acordado en [ADR-0007](0007-development-basemap-provider.md).
- **Servir notas de versión y ayuda desde un endpoint remoto o mantenerlas solo en Markdown externo:** descartada porque incumple el refinamiento de `HU-096`/`HU-098` de consultar notas y versión integradas en el propio artefacto sin depender de red.

## Consecuencias

- Define la arquitectura de referencia para los cortes técnicos del Sprint 13: contrato `packages/contracts/src/errors.ts` y filtro HTTP global en `apps/api/src/common/http-exception.filter.ts`, homogeneización de estados y conservación de formularios con idempotencia en `apps/mobile/` y `apps/admin/`, auditoría y correcciones WCAG 2.2 AA / TalkBack / VoiceOver (`HU-095`), ruta `/help` con módulo `apps/mobile/src/shared/release/` (`HU-096`, `HU-098`) y pruebas de regresión y migración sin pérdida de datos.
- Esta propuesta permanece pendiente de inspección en Sprint Planning, capacidad de Developers y validación del Product Owner.
- `HU-028` (tiempo real), `HU-024` (rutas accesibles certificadas sin datos de campo), `HU-078`/`HU-079` (estadísticas/exportación) y `HU-096.3`/`HU-096.4` (hasta aprobación de canal de soporte) no se dan por cerradas sin evidencia conforme a sus condiciones.

## Referencias

- [Plan del Sprint 13](../iterations/sprint-13/README.md)
- [HU-094, HU-095, HU-096, HU-098 — Seguridad, privacidad y calidad](../requirements/user-stories/08-security-privacy-and-quality.md)
- [ADR-0007 — Proveedor de cartografía base para el incremento inicial](0007-development-basemap-provider.md)
- [ADR-0010 — Cliente público web](0010-public-web-client.md)
- [ADR-0011 — Cliente web público y renderizadores cartográficos](0011-public-web-client-and-map-renderer.md)
- [ADR-0022 — Aislamiento, sincronización y borrado de información personal](0022-personal-data-isolation-sync-and-deletion.md)
- [ADR-0023 — Bandeja de avisos y presentación local](0023-in-app-notifications-and-local-presentation.md)
