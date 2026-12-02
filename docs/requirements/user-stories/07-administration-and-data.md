# Historias de usuario: administración y datos

## HU-070 — Gestionar edificios y lugares

- **Prioridad:** Alta
- **Historia:** Como gestor, quiero crear, modificar y desactivar lugares del campus, para mantener actualizado el mapa.
- **Criterios de aceptación:**
  - **HU-070.1** El gestor puede crear un borrador con nombre público, categoría activa, coordenadas, descripción opcional y procedencia con fecha de comprobación.
  - **HU-070.2** Puede editar los datos y accesos. Editar un lugar publicado prepara una nueva revisión; la información pública vigente no cambia hasta que se publique expresamente esa revisión.
  - **HU-070.3** Puede desactivar un lugar con un motivo obligatorio. La desactivación es lógica, conserva el historial y las referencias existentes, y excluye el lugar de búsquedas públicas y rutas nuevas.
  - **HU-070.4** El servidor rechaza nombre vacío, categoría inexistente o inactiva, coordenadas inválidas, falta de procedencia o fecha de comprobación, y puntos fuera de la cobertura cartográfica configurada para el Campus de Moncloa.
  - **HU-070.5** Solo un gestor o administrador puede publicar. Los clientes público móvil y web reciben lugares activos publicados; borradores y revisiones no publicadas nunca aparecen en sus consultas.
- **Refinamiento del Product Owner — Sprint 10 (30-11-2026):** La creación y edición no publican automáticamente. Un lugar público debe conservar fuente o método de comprobación y fecha; la geometría de cobertura sirve para delimitar el catálogo de la aplicación y no representa un lindero oficial de la UCM. Desactivar no borra el registro ni las referencias de favoritos: una referencia guardada debe poder identificarse como no disponible, sin ofrecerla como destino vigente.
- **Reglas y dependencias:** Toda publicación y desactivación requiere autorización server-side y trazabilidad de actor/fecha/acción; la desactivación requiere además un motivo. Los lugares desactivados no aparecen en búsquedas activas ni se usan en rutas nuevas.

**Análisis INVEST:**

- **I · Independiente.** Requiere el panel administrativo y catálogo persistido en API; es la base para que los clientes no dependan de ficheros estáticos.
- **N · Negociable.** Los detalles de presentación y los campos opcionales pueden evolucionar; la publicación explícita, la procedencia y la conservación de referencias quedan fijadas para este corte.
- **V · Valiosa.** Mantiene vivo y fiable el catálogo del campus sin tener que recompilar la app móvil por cada cambio.
- **E · Estimable.** CRUD validado en servidor, desactivación lógica y propagación al catálogo público acotan bien Sprint 10.
- **S · Pequeña.** Alta, edición, desactivación y lectura pública sincronizada forman una entrega vertical clara.
- **T · Comprobable.** Crear lugar, publicarlo comprobando aparición en mapa/búsqueda, desactivarlo después y verificar que desaparece conservando historial/favoritos.

## HU-071 — Gestionar puntos y categorías

- **Prioridad:** Alta
- **Historia:** Como gestor, quiero administrar categorías y puntos de interés, para organizar la información del campus.
- **Criterios de aceptación:**
  - **HU-071.1** El gestor puede crear y editar borradores de categoría, y solicitar su publicación o desactivación mediante una acción explícita.
  - **HU-071.2** Una categoría incluye un nombre público comprensible, una descripción opcional y un icono opcional acompañado de una etiqueta textual; el icono no es el único medio para identificarla.
  - **HU-071.3** El servidor rechaza nombres vacíos o duplicados tras eliminar espacios exteriores e ignorar mayúsculas/minúsculas. No se elimina físicamente una categoría que tenga lugares asociados.
  - **HU-071.4** No puede desactivarse una categoría referenciada por lugares activos publicados hasta reasignar o desactivar esos lugares. El orden elegido solo se refleja en clientes públicos tras publicar el cambio.
  - **HU-071.5** Solo gestor o administrador puede publicar o desactivar categorías. Cada cambio queda auditado y los clientes públicos reciben únicamente categorías activas publicadas.
- **Refinamiento del Product Owner — Sprint 10 (30-11-2026):** Los identificadores que mantengan las relaciones entre categorías y lugares deben permanecer estables aunque cambie el nombre visible. La desactivación no equivale a borrar. Para evitar que los clientes reciban elementos huérfanos, la categoría solo puede salir de publicación cuando los lugares activos asociados hayan sido reasignados o desactivados.
- **Reglas y dependencias:** El texto visible debe identificar cada categoría por sí mismo. La administración y publicación requieren autorización server-side y registro de auditoría.

**Análisis INVEST:**

- **I · Independiente.** Se integra junto al catálogo de lugares y auditoría sin requerir importaciones automáticas externas.
- **N · Negociable.** La colección técnica de iconos puede concretarse durante el diseño; el nombre textual obligatorio y la prohibición de depender solo del icono son criterios fijos.
- **V · Valiosa.** Evita categorías huérfanas o duplicadas y mantiene ordenada la leyenda pública.
- **E · Estimable.** Validación de unicidad, bloqueo de borrado con elementos asignados, reordenación y auditoría delimitan el esfuerzo.
- **S · Pequeña.** Administración de categorías con integridad referencial cabe en un corte acotado de Sprint 10.
- **T · Comprobable.** Intentar eliminar categoría en uso esperando rechazo, reasignar/desactivar ordenadamente y verificar registro en auditoría.

## HU-072 — Gestionar transporte y paradas

- **Prioridad:** Alta
- **Historia:** Como gestor, quiero mantener líneas, paradas y horarios, para ofrecer información fiable sobre los autobuses.
- **Criterios de aceptación:**
  - **HU-072.1** El gestor puede consultar líneas, paradas, recorridos y calendarios del conjunto vigente, y crear o editar registros cuyo origen esté marcado como manual.
  - **HU-072.2** En los registros manuales puede asociar paradas a líneas y ordenar el recorrido; en los registros GTFS el orden y las asociaciones proceden del conjunto importado.
  - **HU-072.3** Puede registrar horarios y días de servicio para registros manuales; en los registros GTFS se muestran los horarios estáticos y calendarios recibidos de la fuente.
  - **HU-072.4** Puede marcar datos manuales como provisionales o confirmados. En los registros GTFS, la vigencia se deriva de la fuente y el periodo de servicio; el gestor no puede declararlos vigentes manualmente.
  - **HU-072.5** Puede desactivar temporalmente una línea o parada manual o importada y reactivarla explícitamente. La desactivación administrativa conserva registro, motivo e historial. Las entidades que desaparecen de un snapshot GTFS completo también se desactivan lógicamente al publicar la nueva versión.
- **Refinamiento del Product Owner — Sprint 11 (02-12-2026):** El primer corte distingue campos de origen manual, campos derivados de GTFS y el estado administrativo local. Los campos que aporta EMT se actualizan desde un nuevo conjunto autorizado, no mediante edición manual campo a campo. El gestor puede aplicar una desactivación local con motivo a una línea/parada de cualquiera de los dos orígenes; esa decisión no altera los datos de EMT y persiste tras importaciones posteriores hasta una reactivación explícita. Si una corrección local de los campos fuente resulta necesaria, el equipo deberá refinarla como un flujo separado antes de implementarla.
- **Reglas y dependencias:** Los datos importados conservan fuente, versión, hash y fechas de actualización/importación. No se presentan los horarios estáticos como llegadas en tiempo real; HU-028 queda fuera de este alcance.

**Análisis INVEST:**

- **I · Independiente.** Extiende el modelo de gestión de Sprint 10 al dominio GTFS/transporte construido en Sprint 4.
- **N · Negociable.** Se puede acordar la interfaz de ordenación de paradas en un recorrido y el detalle de calendarios especiales.
- **V · Valiosa.** Permite corregir incidencias o desvíos estáticos de paradas y líneas manteniendo procedencia y estado de calidad.
- **E · Estimable.** Gestión de líneas, paradas ordenadas, horarios, estados de calidad y desactivación acotan el trabajo de Sprint 11.
- **S · Pequeña.** Conviene separar el mantenimiento manual de paradas/líneas de la importación masiva externa (HU-074).
- **T · Comprobable.** Editar una parada y el orden en una línea, marcar estado provisional/desactualizado y comprobar el reflejo en la consulta pública.

## HU-073 — Gestionar accesibilidad

- **Prioridad:** Alta
- **Historia:** Como gestor, quiero actualizar los datos de accesibilidad, para que las rutas adaptadas se basen en información fiable.
- **Criterios de aceptación:**
  - **HU-073.1** El gestor puede registrar un acceso, recurso u obstáculo con tipo, ubicación o ámbito afectado, procedencia y fecha de observación o comprobación. Un dato nuevo empieza como `unknown`.
  - **HU-073.2** Puede aplicar los estados de certeza `confirmed`, `unknown`, `unavailable` o `affected` definidos en ADR-0017. `confirmed` exige referencia a evidencia y revisión autorizada; una etiqueta comunitaria de OpenStreetMap, por sí sola, no basta.
  - **HU-073.3** Cada revisión conserva actor, fecha, fuente y fecha prevista de próxima revisión. El estado `affected` requiere fuente y vigencia comprobable; al vencer, pasa a revisión pendiente/`unknown`, sin inferir que el problema se resolvió.
  - **HU-073.4** Solo gestor o administrador puede publicar un dato revisado. El cliente público muestra su estado y fecha de comprobación y no expone borradores ni afirma que el estado sea una certificación institucional de la UCM.
  - **HU-073.5** Los clientes y el cálculo de rutas no presentan una ruta como accesible cuando un acceso o tramo crítico carece de datos `confirmed` vigentes; desconocido, afectado, caducado o no disponible no equivale a accesible.
- **Refinamiento del Product Owner — Sprint 10 (30-11-2026):** La autorización para editar o revisar en UniMovil identifica una responsabilidad dentro de la aplicación, no una competencia institucional. Si no existe una fuente autorizada o evidencia suficiente para una afirmación, el dato permanece `unknown`. La vigencia indicada por la fuente prevalece sobre el umbral general de HU-075 cuando sea más corta.
- **Reglas y dependencias:** Se aplican los estados, la procedencia y los límites de certeza de ADR-0017. No se infiere disponibilidad, apertura o accesibilidad a partir de coordenadas o de una geometría.

**Análisis INVEST:**

- **I · Independiente.** Permite empezar a poblar atributos confirmados sobre el modelo de certeza definido en ADR-0017 y Sprint 5.
- **N · Negociable.** El catálogo puede incorporar atributos adicionales; los estados de ADR-0017, la evidencia trazable y la revisión antes de confirmar son condiciones de publicación.
- **V · Valiosa.** Es el habilitador real para que HU-024 pueda ofrecer rutas accesibles respaldadas por datos verificados.
- **E · Estimable.** Formulario de atributos con estado operativo, fecha de revisión, restricción y auditoría de autoría delimitan la tarea.
- **S · Pequeña.** Cabe como módulo de edición de accesos dentro del panel de catálogo de Sprint 10.
- **T · Comprobable.** Registrar un ascensor operativo con fecha de revisión, marcarlo después fuera de servicio y verificar autoría y cambio en la ficha pública.

## HU-074 — Importar datos externos

- **Prioridad:** Media
- **Historia:** Como administrador, quiero importar datos de fuentes autorizadas, para reducir la actualización manual de información de movilidad.
- **Criterios de aceptación:**
  - **HU-074.1** El administrador puede iniciar una importación del archivo ZIP estático GTFS oficial de EMT Madrid aprobado para este corte; no se aceptan URL o formatos arbitrarios.
  - **HU-074.2** Antes de aplicar datos, el sistema valida el archivo y sus relaciones y presenta una vista previa con versión/fechas disponibles, hash, conteos de altas/cambios/desactivaciones, advertencias y errores.
  - **HU-074.3** Los errores indican el archivo y, cuando corresponda, fila, campo y causa de forma que el operador pueda corregir o sustituir el conjunto, sin exponer trazas internas.
  - **HU-074.4** La importación se trata como un snapshot completo: solo se puede publicar si no hay errores bloqueantes; ante un error bloqueante no cambia ningún registro del snapshot activo. Los elementos omitidos en un snapshot válido se desactivan lógicamente, no se borran físicamente. Una desactivación administrativa local se conserva al actualizar el snapshot y solo se revierte mediante reactivación explícita.
  - **HU-074.5** Se conservan fuente, versión/identificador disponible, hash del archivo, fechas de la fuente y de importación, resultado y operador. Reimportar el mismo archivo no duplica ni altera el resultado publicado.
- **Reglas y dependencias:** La fuente inicial seleccionada es el recurso oficial estático de EMT Madrid documentado en [ADR-0013](../../adr/0013-emt-gtfs-and-transit-routing.md) y [Fuentes de datos](../../development/data-sources.md). El límite inicial es GTFS ZIP; GeoJSON, OSM, avisos operativos, ETA, importaciones incrementales y scraping quedan fuera. Las reglas técnicas para validar el estándar GTFS, aplicar el snapshot de forma atómica y generar el informe las concretan Developers.

**Refinamiento del Product Owner — Sprint 11 (02-12-2026):** El uso del archivo y las decisiones de publicación son explícitos y supervisados: seleccionar archivo, validar, revisar la vista previa y confirmar. No se programa la descarga ni se publica automáticamente una actualización. La desaparición de entidades se interpreta como baja solo después de validar y confirmar el snapshot completo. Un conjunto con errores bloqueantes nunca sustituye datos activos ni elimina desactivaciones administrativas locales.

**Análisis INVEST:**

- **I · Independiente.** Se limita al ciclo de actualización del conjunto GTFS; la interfaz de mantenimiento manual de HU-072 puede desarrollarse separadamente.
- **N · Negociable.** La fuente y el formato inicial están acotados; los detalles del informe y las reglas técnicas de validación se concretan en diseño sin cambiar la conservación segura del snapshot.
- **V · Valiosa.** Permite renovar los horarios con una fuente pública trazable y evita dejar el catálogo parcialmente actualizado.
- **E · Estimable.** Archivo único, flujo manual de vista previa/confirmación, validación y publicación idempotente delimitan el primer corte.
- **S · Pequeña.** No incluye otros formatos, fuentes, programación automática, ETA ni incidencias; la vista previa no se convierte en herramienta general de ETL.
- **T · Comprobable.** Un ZIP corrupto o con error bloqueante deja activo el snapshot previo; un ZIP válido se previsualiza y publica una vez; repetirlo no crea duplicados.

## HU-075 — Consultar el estado de los datos

- **Prioridad:** Alta
- **Historia:** Como gestor, quiero conocer cuándo se actualizó cada dato, para detectar información obsoleta.
- **Criterios de aceptación:**
  - **HU-075.1** La vista de gestión muestra, para cada registro o conjunto, fuente o método de obtención, última actualización, última comprobación y próxima fecha de revisión como datos distintos.
  - **HU-075.2** Los datos de lugar requieren revisión al menos cada 365 días desde su última comprobación; los datos de accesibilidad, cada 90 días. Una vigencia más corta publicada por la fuente prevalece. La taxonomía de categorías no caduca por tiempo, pero se revisa en cada publicación del catálogo.
  - **HU-075.3** Al superar la fecha de revisión, el registro se marca como pendiente de revisión. Un lugar puede seguir visible con una advertencia de antigüedad; un atributo de accesibilidad vencido pasa a `unknown` y no respalda afirmaciones de accesibilidad. Un dato no se marca como resuelto o no disponible solo por haber caducado.
  - **HU-075.4** El gestor puede filtrar por revisión vencida, estado de certeza y error de actualización. Los errores internos de sincronización se limitan a la vista administrativa y no exponen detalles operativos a clientes públicos.
  - **HU-075.5** Los usuarios reciben una indicación comprensible de la fecha o antigüedad de la información publicada. Ningún cliente presenta un registro vencido como comprobación vigente.
- **Refinamiento del Product Owner — Sprint 10 (30-11-2026):** Los umbrales iniciales de revisión del catálogo son 365 días para lugares y 90 días para accesibilidad. No son garantía de exactitud ni amplían una vigencia más corta indicada por una fuente. Las categorías son datos de configuración gestionados, no una observación física; su fecha y autoría se conservan, pero no se les asigna caducidad automática.
- **Refinamiento del Product Owner — Sprint 11 (02-12-2026):** Para un conjunto GTFS se distinguen la fecha de actualización declarada por el proveedor, la fecha de importación, la fecha de comprobación y el intervalo de servicio que declare el propio feed. La vigencia publicada por la fuente prevalece; no se infiere que un conjunto esté actualizado por el mero hecho de descargarlo. Si el feed no ofrece un intervalo de servicio evaluable, el panel lo muestra como vigencia no declarada y no lo etiqueta como actualizado. Un periodo vencido lo marca desactualizado sin borrar automáticamente el último snapshot válido.
- **Reglas y dependencias:** El vencimiento expresa que hace falta revisar, no que el dato sea falso ni que el recurso haya dejado de estar disponible. Los cálculos usan la última comprobación, no una edición de formato que no haya verificado el contenido.

**Análisis INVEST:**

- **I · Independiente.** Puede construirse sobre metadatos de procedencia y fecha ya documentados en `data-sources.md` y en los conjuntos del catálogo.
- **N · Negociable.** La presentación y los filtros pueden ajustarse; los umbrales iniciales y la precedencia de vigencias de origen quedan fijados aquí. Las fuentes nuevas pueden imponer una vigencia menor.
- **V · Valiosa.** Da control operativo para detectar caducidad antes de que afecte a los usuarios.
- **E · Estimable.** Panel de salud de conjuntos, cálculo de vencimiento, filtro de obsolescencia e indicador público acotan el alcance.
- **S · Pequeña.** Vista de estado por conjunto en admin + etiqueta de vigencia en consulta pública cabe limpiamente entre Sprints 10 y 11.
- **T · Comprobable.** Simular un conjunto cuya fecha supera el periodo de validez y comprobar el filtro en admin y el aviso al usuario.

Para el corte de Sprint 11, HU-075 incluye también la fuente GTFS: se muestra el periodo de servicio cuando el feed lo declara, la fecha de actualización del proveedor, la importación y la última comprobación. La falta de un periodo evaluable se comunica como desconocido/no declarado; no se convierte en una fecha artificial de vencimiento ni en una afirmación de vigencia.

## HU-076 — Gestionar usuarios y roles

- **Prioridad:** Alta
- **Historia:** Como administrador, quiero gestionar cuentas y roles, para controlar quién puede administrar la plataforma.
- **Criterios de aceptación:**
  - **HU-076.1** El administrador puede localizar una cuenta mediante los datos mínimos necesarios para distinguirla y consultar su estado y roles actuales.
  - **HU-076.2** Puede activar, bloquear o desactivar una cuenta con motivo. El bloqueo/desactivación impide nuevas operaciones administrativas de forma inmediata; no elimina la cuenta, su historial ni sus referencias auditables.
  - **HU-076.3** Solo un administrador puede asignar o retirar los roles `manager` y `admin` mediante una operación autorizada en servidor. `manager` puede gestionar y publicar catálogo; `admin` conserva esas capacidades y además administra cuentas/roles y consulta las funciones administrativas reservadas a ese rol.
  - **HU-076.4** Todo cambio de estado o rol registra actor, fecha, acción, resultado y valores de rol/estado anterior y nuevo, sin incluir contraseñas, tokens ni cargas completas de solicitud.
  - **HU-076.5** El sistema impide bloquear, desactivar o retirar el rol del último administrador activo. La comprobación es atómica: antes debe existir otro administrador activo. La afiliación declarada en el perfil no otorga roles.
- **Refinamiento del Product Owner — Sprint 10 (30-11-2026):** `manager` y `admin` reutilizan la nomenclatura de ADR-0019. El rol `manager` no administra cuentas ni asigna roles. El administrador tiene las capacidades de gestión más las funciones de gobierno. Cambios de rol, altas o bloqueos solo son efectivos si los valida el servidor; los clientes no pueden autoconcederse privilegios. Bloquear una cuenta no es un borrado físico y no altera la historia auditada.
- **Reglas y dependencias:** La autorización se decide en servidor conforme a ADR-0015; el perfil, la dirección de correo o la relación declarada con la UCM no conceden permisos. La protección del último administrador debe funcionar también ante cambios concurrentes.

**Análisis INVEST:**

- **I · Independiente.** Depende de la capa de cuentas/roles y auditoría de Sprints 6 y 8; no depende de mapas ni transporte.
- **N · Negociable.** El texto de confirmación y la presentación de los cambios pueden concretarse durante el diseño; la matriz de roles y la protección atómica del último administrador quedan fijadas.
- **V · Valiosa.** Permite delegar tareas de gestión con control estricto de privilegios y protección frente a bloqueos accidentales.
- **E · Estimable.** Búsqueda, cambio de estado/rol en servidor, regla transaccional de último administrador y auditoría delimitan el trabajo.
- **S · Pequeña.** Administración de roles y estados de cuenta forma un módulo vertical muy bien acotado.
- **T · Comprobable.** Promover a gestor comprobando acceso, intentar retirar el último rol administrador comprobando bloqueo/protección y revisar auditoría.

## HU-077 — Consultar auditoría administrativa

- **Prioridad:** Media
- **Historia:** Como administrador, quiero consultar los cambios administrativos, para saber quién modificó la información y cuándo.
- **Criterios de aceptación:**
  - **HU-077.1** La persona administradora autorizada puede consultar eventos de gestión de incidencias y filtrar por actor, acción, identificador del elemento y periodo.
  - **HU-077.2** Cada evento muestra actor, fecha, acción, tipo e identificador del elemento afectado y resultado; estado, categoría, prioridad de gestión, asignación y publicación muestran los valores anterior y nuevo mediante campos permitidos.
  - **HU-077.3** Los eventos se muestran del más reciente al más antiguo. La consulta permite recorrer resultados sin cambiar ni eliminar registros.
  - **HU-077.4** También quedan visibles los intentos autenticados rechazados por permiso o transición inválida, identificados por un código de motivo; los intentos anónimos no se incorporan a esta consulta funcional.
  - **HU-077.5** No se muestran contraseñas, tokens, correos, contenido de fotografías, descripciones originales, respuestas privadas ni cargas completas de solicitudes.
  - **HU-077.6** La auditoría refleja cada acción administrativa satisfactoria que cambie categoría, prioridad de gestión, asignación, estado o publicación, además de accesos autorizados a evidencias privadas.
  - **HU-077.7** La consulta no incluye la identidad de quienes aportan confirmaciones de HU-056; solo muestra los agregados vigentes definidos en esa historia.
- **Refinamiento del Product Owner — Sprint 8 (27-11-2026):** HU-077 cubre en este corte la auditoría de incidencias, no los cambios de catálogo, rutas o transporte de futuros incrementos. El identificador del actor es interno y estable; no se necesita exponer su correo. Los detalles se limitan a los campos permitidos para la acción, sin copiar el contenido completo del reporte ni de las evidencias.
- **Reglas y dependencias:** La consulta se reserva a administradores autorizados, no a gestores por el mero hecho de tramitar incidencias. La interfaz ordinaria no ofrece edición ni borrado. No se establece un plazo de conservación ni una política de borrado excepcional sin aprobación competente; hasta entonces, el alcance se limita a datos sintéticos en Supabase local y no autoriza operar con datos reales o un servicio remoto.

**Análisis INVEST:**

- **I · Independiente.** Se apoya en la tabla de eventos auditables creada en Sprint 8; cualquier módulo posterior solo emite eventos hacia ella.
- **N · Negociable.** Se puede ajustar la presentación de resultados y paginación sin cambiar los filtros o límites de información acordados.
- **V · Valiosa.** Aporta rendición de cuentas y capacidad de diagnóstico ante cambios erróneos o accesos indebidos.
- **E · Estimable.** Consulta de solo lectura con filtros por actor, acción, elemento y periodo, redacción estricta y autorización exclusiva de rol administrador delimitan la historia.
- **S · Pequeña.** Vista de consulta filtrada en `apps/admin` + endpoint solo lectura cabe perfectamente en Sprint 8.
- **T · Comprobable.** Realizar una acción de gestión y una lectura de evidencia, comprobar sus eventos sin contenido sensible, filtrar por actor/fecha y comprobar denegación de edición o borrado.

## HU-078 — Consultar estadísticas de uso

- **Prioridad:** Media
- **Historia:** Como gestor, quiero consultar estadísticas agregadas, para conocer las necesidades de movilidad del campus.
- **Criterios de aceptación:**
  - **HU-078.1** Se pueden consultar usuarios activos, búsquedas, rutas, lugares e incidencias.
  - **HU-078.2** Las estadísticas se pueden filtrar por periodo y categoría.
  - **HU-078.3** Los datos se muestran de forma agregada.
  - **HU-078.4** No se puede identificar a una persona a partir de una estadística ordinaria.
  - **HU-078.5** El sistema identifica el periodo y la fuente de cada indicador.
- **Reglas y dependencias:** Las estadísticas no deben conservar más datos personales de los necesarios para su cálculo.

**Análisis INVEST:**

- **I · Independiente.** Fuera del horizonte inmediato hasta definir finalidad y política de privacidad/telemetría aprobadas.
- **N · Negociable.** Puede acordarse qué métricas agregadas y umbrales mínimos de anonimato se calculan.
- **V · Valiosa.** Ayudaría a priorizar mejoras en zonas o servicios más demandados sin invadir privacidad individual.
- **E · Estimable.** Requiere concretar primero la fuente de eventos y criterios de agregación antes de estimar con fiabilidad.
- **S · Pequeña.** Cuando se refine, conviene dividir por dominio (incidencias agregadas frente a uso de búsquedas/rutas).
- **T · Comprobable.** Consultar indicadores por periodo verificando agregación sin identificadores personales ni desgloses individualizables.

## HU-079 — Exportar información e informes

- **Prioridad:** Baja
- **Historia:** Como gestor, quiero exportar datos e informes, para analizarlos y compartirlos con responsables autorizados.
- **Criterios de aceptación:**
  - **HU-079.1** El usuario autorizado puede elegir el tipo de información y periodo.
  - **HU-079.2** La exportación respeta los permisos de quien la solicita.
  - **HU-079.3** Los datos personales se excluyen o anonimizan cuando no sean necesarios.
  - **HU-079.4** El sistema informa del formato y fecha de generación.
  - **HU-079.5** La generación de un informe no bloquea el funcionamiento normal de la aplicación.
- **Reglas y dependencias:** Los formatos disponibles y los límites de exportación deben definirse antes de la implementación.

**Análisis INVEST:**

- **I · Independiente.** Se apoya en datos ya existentes y permisos definidos, pero permanece fuera del horizonte actual hasta concretar formatos y privacidad.
- **N · Negociable.** Formatos iniciales (CSV/JSON) y límites de tamaño o periodo por exportación son negociables.
- **V · Valiosa.** Facilita entregar balances periódicos a responsables autorizados sin exponer datos personales innecesarios.
- **E · Estimable.** Pendiente de definir formatos permitidos, reglas de anonimización y límites de carga.
- **S · Pequeña.** Conviene acotarla a un primer informe agregado (por ejemplo resumen de incidencias por periodo).
- **T · Comprobable.** Exportar como gestor autorizado verificando anonimización, metadatos de generación y rechazo ante rol no autorizado.

## HU-080 — Gestionar fuentes con errores

- **Prioridad:** Alta
- **Historia:** Como administrador, quiero recibir errores de actualización de fuentes externas, para evitar mostrar datos incorrectos sin advertencia.
- **Criterios de aceptación:**
  - **HU-080.1** El sistema registra fallos de descarga, apertura del ZIP, formato, relaciones o validación del snapshot.
  - **HU-080.2** El administrador puede consultar fecha, fuente/archivo y errores con contexto accionable —archivo, fila/campo y categoría cuando estén disponibles—, sin trazas internas ni contenido completo innecesario.
  - **HU-080.3** Si falla una actualización, el último snapshot válido permanece disponible y se señala su estado como pendiente de actualización/desactualizado; un intento fallido no se presenta como fecha de actualización.
  - **HU-080.4** Un error bloqueante o parcial impide publicar cualquier parte del snapshot nuevo y no elimina ni modifica los registros activos.
  - **HU-080.5** El administrador puede iniciar un nuevo intento después de disponer de un archivo corregido o de recuperar la fuente. El sistema no reintenta ni publica automáticamente en este alcance.
- **Refinamiento del Product Owner — Sprint 11 (02-12-2026):** Para el flujo GTFS aprobado, los errores bloqueantes cancelan la publicación completa. Se conserva el snapshot anterior, aunque su vigencia pueda aparecer vencida o desconocida. Los detalles operativos solo se muestran en administración; los clientes públicos reciben el estado de vigencia comprensible, no trazas ni errores internos.
- **Reglas y dependencias:** El estado y la política de conservación se aplican al snapshot GTFS completo. El mecanismo de reintento, persistencia de errores, retención de archivos y transacciones requiere diseño de Developers; esta historia no autoriza automatización ni elimina datos previos por indisponibilidad de la fuente.

**Análisis INVEST:**

- **I · Independiente.** Complementa directamente HU-074 y HU-075 dentro del ciclo de salud e importación de fuentes de Sprint 11.
- **N · Negociable.** Se puede acordar cómo se clasifica la severidad del fallo y cuándo pasa una fuente a estado desactualizado.
- **V · Valiosa.** Evita que un fallo de importación borre datos útiles o muestre información errónea sin aviso al público.
- **E · Estimable.** Registro de errores, conservación del snapshot válido previo, marcado como desactualizado y botón de reintento delimitan la historia.
- **S · Pequeña.** Forma parte directa de la gestión de fallos y reintentos del importador de Sprint 11.
- **T · Comprobable.** Provocar error de validación o conexión durante una importación comprobando conservación de datos previos, aviso y reintento posterior.

Para las pruebas de aceptación de Sprint 11, comprobar al menos: ZIP ilegible; snapshot estructuralmente válido; claves estables repetidas; un feed válido que omite una entidad anterior; fecha de fin vencida; y feed sin periodo de servicio declarable. La política de cuáles advertencias no bloquean la publicación se documentará junto con las reglas de validación técnica antes de implementarlas.
