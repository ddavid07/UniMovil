# Catálogo funcional de UniMovil

## 1. Descripción del producto

UniMovil ofrece una experiencia pública para orientarse por el Campus de Moncloa y consultar lugares, rutas y transporte. El catálogo registra las capacidades del producto junto con su estado actual: implementado y publicado, parcialmente disponible, propuesto o no disponible por falta de fuente o verificación.

Los Sprints 1–7 están incorporados a `main` mediante [PR #50](https://github.com/ddavid07/UniMovil/pull/50); los Sprints 8–14 también están integrados y cerrados con aceptación del Product Owner y sus límites documentados en cada plan. Las funcionalidades futuras o criterios abiertos no se consideran cerrados por aparecer en una historia o plan de Sprint.

## 2. Tipos de usuario

### 2.1. Público

- Consultar el mapa, buscar lugares y ver resultados en una lista alternativa.
- Consultar rutas y horarios disponibles sin registrarse.
- Solicitar ubicación puntual opcionalmente.
- **Estado:** las capacidades públicas de los Sprints 1–5, 7 y 9–14 (mapa, búsqueda, rutas, transporte, accesibilidad, incidencias públicas, avisos oficiales, enlaces compartidos, estados de error, `/help` y pulido visual AA) están implementadas y publicadas en móvil y web (`HU-099`); sus límites se detallan en las historias y planes enlazados.

### 2.2. Usuario registrado

- Crear, recuperar y eliminar una cuenta.
- Consultar el perfil propio y guardar favoritos privados.
- Comunicar incidencias y consultar su historial.
- **Estado:** las capacidades implementadas de cuenta, favoritos, incidencias (Sprints 6–7), preferencias de movilidad e idioma/presentación, rutas guardadas, historial con `opt-out` y buzón de notificaciones (Sprint 12) se probaron localmente con Supabase y datos sintéticos y se publicaron. No hay servicio de producción configurado.

### 2.3. Gestor de movilidad

- Revisar incidencias y mantener datos o avisos cuando exista autorización.
- **Estado:** el panel administrativo y la gestión de incidencias/avisos se implementaron en los Sprints 8–9. La gestión de lugares, categorías, accesibilidad, salud del catálogo y permisos se aceptó en Sprint 10; la administración e importación GTFS y su consumo público se implementaron y aceptaron en Sprint 11. La validación nativa Android/iOS de Sprint 11 queda como excepción documentada.

### 2.4. Administrador

- Administrar roles, fuentes y configuración global.
- **Estado:** el panel y las operaciones de gestión de incidencias/avisos, cuentas/roles, catálogo y fuentes GTFS están implementados en los Sprints 8–11. Sprint 11 incorporó el flujo explicable de importación manual y salud de datos; la operación institucional real de estas fuentes sigue fuera del alcance documentado.

## 3. Registro, acceso y cuenta

**Historias relacionadas:** HU-001–007, HU-090–093.
**Estado:** corte implementado en el Sprint 6.

- La consulta pública de mapa y búsqueda no exige cuenta.
- El flujo de cuenta incluye registro, inicio y cierre de sesión, recuperación, consulta y modificación del perfil mínimo y eliminación.
- La identidad y autenticación usan Supabase Auth; NestJS valida las solicitudes privadas y aplica autorización.
- La sesión nativa se guarda con Expo SecureStore. La sesión web usa un BFF NestJS y cookie segura; los tokens de renovación se protegen en servidor.
- Los favoritos se asocian a la cuenta y persisten entre sesiones.
- Las pruebas utilizan el stack Supabase local y usuarios sintéticos. No se configuraron servicio remoto, SMTP gestionado ni cuentas de producción.

## 4. Mapa del Campus de Moncloa

**Historias relacionadas:** HU-010–012, HU-016, HU-099.
**Estado:** mapa base, delimitación aproximada, marcadores, atribución, controles, filtros y avisos/restricciones con afección a rutas implementados.

- Mostrar un mapa interactivo con movimiento, zoom y recuadre del campus.
- Dibujar el polígono de cobertura y los lugares del catálogo.
- Mantener visible la atribución cartográfica.
- Activar y desactivar categorías de lugares.
- Solicitar ubicación puntual solo después de una acción y conservar el mapa manual si se deniega el permiso.
- No presentar la cobertura OSM como linde oficial.
- No precargar ni descargar teselas; el mapa base no ofrece uso offline.
- HU-016 —cierres y restricciones— está cerrada en el Sprint 9 con vista pública y banner en cálculo de rutas.

## 5. Búsqueda y consulta de lugares

**Historias relacionadas:** HU-013–017.
**Estado:** búsqueda local y selección implementadas; las capacidades de una ficha dependen de los datos confirmados.

- Buscar por nombre, categoría y términos asociados disponibles en el catálogo.
- Mostrar sugerencias y un estado comprensible sin coincidencias.
- Seleccionar un resultado para centrar y resaltar su marcador.
- Ofrecer una lista textual que no depende exclusivamente del mapa.
- Mostrar la información disponible sin inferir horarios, entradas, accesibilidad o servicios que la fuente no confirma.
- Los enlaces compartidos de lugares (`HU-017`, formato versionado `v=1` sin PII) están implementados desde el Sprint 12; otras funciones de lugares no incluidas en los incrementos publicados siguen sujetas al backlog.

## 6. Puntos de interés y servicios

**Historias relacionadas:** HU-010, HU-014–015, HU-041–045.
**Estado:** catálogo local publicado; cobertura y datos variables según fuente.

El catálogo contiene 20 puntos de referencia derivados de OpenStreetMap, comprobados el 23 de noviembre de 2026. Incluye edificios y lugares universitarios, servicios, transporte, aparcamientos, bicicletas y accesos cartografiados. Cada registro conserva metadatos de fuente, licencia y fecha.

- Consultar los lugares del catálogo en mapa y lista.
- Filtrar categorías y abrir un punto como referencia o destino.
- Consultar recursos cercanos desde una ubicación elegida; la distancia geográfica aproximada se distingue de la distancia de una ruta.
- No se infieren operación, disponibilidad, horario, entrada o accesibilidad a partir de una geometría o etiqueta OSM.
- La gestión editorial de lugares, categorías, accesibilidad, salud de vigencia y permisos se implementó en Sprint 10 (`#86`, `#87`, `#89`); la gestión manual/transporte GTFS, importación atómica y señalización de vigencia se implementaron y aceptaron en Sprint 11 (`#97`–`#100`). La validación nativa Android/iOS se mantiene como riesgo aceptado en el [cierre del Sprint 11](../iterations/sprint-11/README.md).

## 7. Planificación de rutas

**Historias relacionadas:** HU-020–025, HU-029, HU-040.
**Estado:** rutas peatonales locales y alternativa directa de autobús implementadas; varias modalidades no están disponibles o siguen pendientes.

- Elegir origen y destino mediante búsqueda o selección en mapa.
- Calcular rutas peatonales sobre el grafo local de OpenStreetMap con Dijkstra.
- Mostrar distancia y duración como estimaciones, instrucciones ordenadas y el tramo asociado a cada paso.
- Si no existe cobertura o conectividad, comunicar que la ruta no está disponible; no dibujar una conexión recta como si fuera camino.
- El grafo conecta un punto con la red solo cuando el nodo más próximo está dentro del límite documentado de 100 metros.
- Comparar una alternativa directa de autobús con tramos peatonales cuando los horarios y conexiones la respaldan.
- No se ofrecen transbordos calculados, red ciclista verificada ni navegación giro a giro en tiempo real.
- HU-024 no se cierra: una preferencia para evitar escaleras conocidas no basta para afirmar que una ruta sea accesible.

## 8. Transporte público y autobuses

**Historias relacionadas:** HU-022, HU-025–028.
**Estado:** horarios programados y consulta de líneas/paradas implementados; operación en tiempo real no disponible.

- Consultar el snapshot GTFS oficial de EMT Madrid con 25 líneas y 65 paradas del campus.
- Mostrar líneas, sentidos, recorridos, paradas ordenadas, calendario y salidas programadas.
- Mostrar fuente, licencia y fecha de actualización.
- Consultar paradas en el mapa y utilizarlas en el planificador.
- Ofrecer una conexión de autobús directa solo cuando la fuente y los tramos a pie la respaldan.
- Los horarios son programados; no representan llegadas, retrasos o posiciones en tiempo real.
- No se copian ni sincronizan avisos operativos de EMT; la interfaz enlaza con la fuente oficial.
- HU-028 depende de una fuente autorizada y de la clave requerida por el servicio ETA; permanece fuera del horizonte actual.

## 9. Aparcamiento y estacionamiento

**Historias relacionadas:** HU-042.
**Estado:** se muestran puntos cartografiados donde existen; condiciones y disponibilidad no están verificadas.

- Consultar puntos de aparcamiento incluidos en el catálogo.
- Mostrar su ubicación y procedencia.
- No afirmar disponibilidad de plazas, horario, autorización de acceso, plazas adaptadas ni condiciones de uso sin una fuente confirmada.
- La administración de puntos, categorías y metadatos de procedencia forma parte del catálogo persistido del Sprint 10 (`HU-070`, `HU-071`), sin inferir disponibilidad en tiempo real.

## 10. Bicicletas, patinetes y movilidad personal

**Historias relacionadas:** HU-022, HU-043–044.
**Estado:** consulta de recursos cartografiados con certeza explícita; ruta ciclista no disponible.

- Consultar recursos para bicicletas o movilidad personal incluidos en el catálogo.
- Mostrar estados desconocidos cuando no haya confirmación de operación o disponibilidad.
- No calcular rutas en bicicleta: no existe una red y unos criterios de circulación verificados para ofrecerlas.
- La administración de accesibilidad y su control de certeza y vigencia (`ADR-0017`, `ADR-0020`) están implementados en el Sprint 10; la integración de fuentes externas GTFS (`ADR-0021`) se implementó y aceptó en el Sprint 11 (12/12/2026).

## 11. Accesibilidad y movilidad adaptada

**Historias relacionadas:** HU-024, HU-040–045.
**Estado:** preferencia de sesión y tratamiento de certeza implementados; ruta accesible no demostrada.

- Consultar recursos con fuente, fecha, ámbito y estado de certeza.
- Distinguir atributos confirmados, desconocidos, no disponibles o afectados.
- Aplicar durante la sesión la preferencia disponible para evitar tramos cartografiados como escaleras.
- No presentar una ruta como accesible para silla de ruedas si faltan atributos confirmados de cualquier tramo o acceso crítico.
- HU-024 permanece abierta hasta disponer de un recorrido real respaldado por atributos confirmados.
- OpenStreetMap se trata como fuente cartográfica comunitaria, no como certificación institucional de accesibilidad.

## 12. Incidencias, problemas y sugerencias

**Historias relacionadas:** HU-050–056.
**Estado:** envío privado, evidencias, historial propio y consulta pública minimizada implementados; gestión institucional pendiente.

- Una persona registrada puede enviar una incidencia con categoría, descripción, prioridad percibida opcional y ubicación seleccionada manualmente.
- La incidencia empieza privada y en estado operativo «received».
- Se permiten hasta tres imágenes por incidencia, de hasta 5 MiB cada una; la API valida el contenido, elimina metadatos EXIF y guarda los archivos en Storage privado.
- El acceso a evidencias pasa por la API autenticada y comprueba la propiedad de la incidencia.
- La persona puede consultar su historial. La vista pública usa una proyección minimizada de registros que estén publicados.
- Las pruebas de feed público utilizan una fixture sintética; no representa una incidencia real.
- El panel de moderación y auditoría de incidencias se implementó en el Sprint 8 en la aplicación administrativa (`apps/admin`); no existe un proceso institucional de publicación en producción.

## 13. Avisos y comunicaciones

**Historias relacionadas:** HU-016, HU-057–059.
**Estado:** ciclo de vida de avisos, vigencia, publicación programada, vista pública y gestión administrativa implementados en el Sprint 9.

- La aplicación mantiene un ciclo completo de creación (borrador), programación, publicación y retirada trazable con motivo obligatorio.
- Las incidencias operativas de EMT se consultan desde el enlace oficial, no mediante una copia local.
- La vista pública móvil y web filtra automáticamente avisos no iniciados o caducados, muestra la atribución a la fuente institucional y advierte en el planificador de rutas cuando una restricción activa afecta al tránsito.

## 14. Notificaciones

**Historias relacionadas:** HU-063–064.
**Estado:** implementadas en el Sprint 12 mediante buzón privado sincronizado y presentación local/foreground opcional.

- El servidor genera eventos idempotentes tras la publicación de un aviso oficial y tras cambios de estado de incidencias propias, aplicando las preferencias de categoría de la cuenta.
- Cada cuenta consulta, marca como leídos y elimina sus propios avisos; se conservan hasta los 100 eventos más recientes y se borran en cascada al eliminar la cuenta.
- Móvil puede mostrar avisos locales al sincronizar el buzón en primer plano; el navegador puede usar Notification API mientras la aplicación está abierta. La falta de permiso no elimina el evento del buzón.
- No se envían notificaciones push ni se promete entrega en segundo plano. Los textos externos son genéricos y los destinos se validan antes de navegar.
- La excepción de validación nativa Android/iOS de este Sprint está registrada en su plan; las exportaciones JavaScript y la integración CI no demuestran ejecución nativa.

## 15. Personalización del usuario

**Historias relacionadas:** HU-029, HU-060–066.
**Estado:** favoritos, preferencias de cuenta, rutas guardadas, historial reciente, enlaces compartidos y presentación localizada implementados en las superficies refinadas en el Sprint 12.

- Guardar y eliminar favoritos privados de lugares y recursos en una cuenta.
- Mantener navegación pública disponible sin iniciar sesión.
- Preferencias de accesibilidad de Sprint 5 limitadas a la sesión.
- Las preferencias generales de movilidad se sincronizan con la cuenta y no sustituyen HU-040; el usuario puede restablecer secciones y ajustar la retención del historial.
- Las rutas guardadas quedan privadas por cuenta con límite de 50; el historial puede optarse por no guardar, tiene un máximo de 30 entradas y se puede borrar de forma individual o completa.
- Los enlaces compartidos usan formato público versionado y una lista permitida de campos; se recalculan con los datos vigentes y no incluyen identidad, sesión ni historial.
- El resumen de datos personales informa recuentos, fines y retención; la implementación local sigue usando Supabase local y datos sintéticos, sin instancia de producción.
- La cobertura `es`/`en` y de unidades/horario está verificada en las superficies incluidas en el Sprint; no se afirma paridad fuera de ese alcance.

## 16. Área de administración y gestión de contenidos

**Historias relacionadas:** HU-054–059, HU-070–080.
**Estado:** aplicación administrativa (`apps/admin`) implementada para gestión de incidencias, avisos, catálogo, accesibilidad, salud de datos, cuentas/roles, auditoría y gestión/importación de transporte GTFS (Sprints 8–11, con pulido visual AA y navegación por teclado en el Sprint 14, `HU-100.5`).

- La revisión y transición autorizada de incidencias y su auditoría están implementadas en `apps/admin` y `apps/api` en el Sprint 8.
- El ciclo de vida y la publicación de avisos del campus se implementaron en Sprint 9.
- La gestión de lugares, categorías, accesibilidad, salud de datos y cuentas/roles está implementada e integrada en `main` en el Sprint 10 (`#86`, `#87`, `#89`, `#92`); CI, incluida la prueba de Supabase local, pasó y el Product Owner aceptó el incremento el 02/12/2026. La validación nativa Android no se realizó y queda como excepción en el [cierre del Sprint](../iterations/sprint-10/README.md).
- La gestión de transporte manual, importación atómica del GTFS EMT y visualización de vigencia con cuatro fechas separadas (`Sprint 11`, `ADR-0021`) cuentan con API/migración `0007` (`#97`), panel administrativo (`#98`), consumo público móvil/web (`#99`) y pruebas de autorización, archivos hostiles e integración Supabase (`#100`). CI pasó y el Product Owner aceptó el incremento el 12/12/2026; la excepción de validación nativa Android/iOS se registra en el [cierre del Sprint](../iterations/sprint-11/README.md).
- Ningún cliente público recibe borradores ni debe poder conceder roles de gestión.

## 17. Estadísticas y análisis

**Historias relacionadas:** HU-078–079.
**Estado:** no implementado y fuera del horizonte actual.

No se recogen estadísticas de uso ni se exportan informes. Cualquier capacidad futura requiere justificar finalidad, minimización, acceso y retención antes de priorizarla.

## 18. Integraciones y fuentes de información

**Estado:** integraciones locales trazables; los servicios de producción no están configurados.

- OpenStreetMap aporta el catálogo, la delimitación aproximada, el grafo peatonal y las teselas raster, con licencias y fechas documentadas.
- EMT Madrid aporta el snapshot GTFS estático usado para recorridos, paradas y horarios.
- Supabase local proporciona Auth, PostgreSQL/PostGIS y Storage para desarrollo y pruebas sintéticas.
- NestJS expone las operaciones privadas y las integraciones de negocio.
- No hay una instancia Supabase remota configurada ni una clave ETA de EMT en el cliente.
- La fuente de cada recurso se mantiene separada del proveedor de teselas; los límites y fechas se actualizan en [Fuentes de datos](../development/data-sources.md).

## 19. Seguridad, privacidad y control de datos

**Historias relacionadas:** HU-001–007, HU-090–093, HU-050–053.
**Estado:** controles de cuenta e incidencias implementados y comprobados localmente; operación real no configurada.

- La consulta pública no requiere cuenta ni permiso de ubicación.
- La ubicación se consulta bajo demanda, se mantiene en memoria y no se envía directamente a servicios de rutas.
- La API valida la identidad y aplica autorización por propietario y rol.
- Los clientes no contienen claves administrativas ni credenciales de servicio.
- En móvil se utiliza almacenamiento seguro del sistema; la sesión web se media con cookie segura y BFF.
- Las incidencias empiezan privadas; las evidencias se guardan en un bucket privado.
- Las pruebas utilizan identidades y datos sintéticos, no reportes personales reales.
- La política de operación con datos reales, titularidad del servicio, SMTP, retención y moderación institucional sigue pendiente.

## 20. Experiencia de uso y soporte

**Historias relacionadas:** HU-094–098, HU-099, HU-100.
**Estado:** el incremento del Sprint 13 fue aceptado el 16/12/2026. `HU-094` quedó aceptada; teclado y zoom web de `HU-095` se verificaron en #133, pero TalkBack/VoiceOver en dispositivos siguen pendientes. La FAQ y la versión cubren `HU-096.1/.2/.5`; `HU-096.3/.4` continúan abiertas por falta de un canal institucional aprobado. La migración poblada de `HU-098.4` tiene evidencia automatizada; la instalación física app-sobre-app sigue pendiente antes de distribuir.

**Actualización del Sprint 14:** los tokens visuales, los componentes compartidos, el refinamiento de mapa y pantallas secundarias y el panel administrativo están integrados en las PR #126, #127, #129–#131, #136 y #140; el seguimiento web/teclado está en #133. El Product Owner aceptó el incremento el 18/12/2026 con una excepción limitada: T8 sigue parcial, `HU-095.4` y la inspección nativa de mapa de `HU-100.2` continúan abiertas. La [evidencia y decisión](../iterations/sprint-14/README.md) no declaran esos criterios satisfechos.

- La interfaz diferencia falta de conexión, error de servidor, permisos, validación, ausencia de resultados y vigencia del dato sin exponer trazas técnicas, conservando borradores activos y evitando envíos duplicados.
- La lista de resultados y los paneles operables ofrecen alternativa textual al mapa y las rutas.
- El cliente web se comprueba automáticamente con Chromium, Firefox y WebKit en ventanas de `1280 × 800`, `390 × 844` y `320 × 640` (`ADR-0024`), sin sustituir Safari real ni los recorridos manuales con TalkBack y VoiceOver.
- No se ofrece uso offline del mapa base (`ADR-0007`).
- La pantalla `/help` muestra preguntas frecuentes bilingües (`es`/`en`), la versión derivada de `apps/mobile/app.json`, el estado de compilación candidata de desarrollo y las notas de versión empaquetadas con conservación de datos en actualización (`HU-098.4`). No existe un canal institucional de soporte aprobado, por lo que `HU-096.3` y `HU-096.4` permanecen abiertos sin publicar direcciones personales ni enlaces a GitHub.

## Documentación relacionada

- [Fundamentos del producto](product-foundations.md)
- [Historias de usuario y criterios de aceptación](user-stories/README.md)
- [Product Backlog](../backlog/product-backlog.md)
- [Planes de Sprint](../iterations/README.md)
- [Decisiones arquitectónicas](../adr/README.md)
- [Fuentes de datos y atribuciones](../development/data-sources.md)
