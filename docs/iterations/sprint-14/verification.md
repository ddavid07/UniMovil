# Sprint 14 · Verificación de los cortes y del incremento integrado

El 15 de diciembre de 2026 se comprobó en Windows el incremento conjunto de los cortes `14.2`–`14.4` sobre `41887c7` (verificación histórica previa a la integración en `main` mediante `#129`–`#131`). La evidencia final del incremento integrado hasta `dce6df8` y la aceptación del Product Owner con excepción limitada del `18/12/2026` figuran en [Evidencia del incremento integrado](#evidencia-del-incremento-integrado).

## Orden de revisión (histórico de cortes `14.2`–`14.4`)

La tabla documenta de qué corte partió cada rama antes de su integración en `main` (`#129`, `#130` y `#131`). Tras integrar `#129` y `#130`, la comparación de `14.4` con `683057e` incluyó únicamente administración, pruebas, CI y documentación.

| Corte y rama                              | Base inicial | Qué revisar                                                                                                                                       |
| ----------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14.2 · codex/sprint-14-campus-map-refresh | main         | HU-010, HU-099 y HU-100.2. Perímetro al 0,035 de opacidad, símbolos diferenciados, ruta, atribución OSM, buscador, lista y «Cómo llegar».         |
| 14.3 · codex/sprint-14-mobile-consistency | 14.2         | HU-095 y HU-100.1, .3 y .4. Primitivos y estados de 14.1 en paneles y pantallas secundarias, aviso «Sin leer» y conservación del destino de ruta. |
| 14.4 · codex/sprint-14-admin-refresh      | 14.3         | HU-095 y HU-100.5. Variables de color, indicador de sección activa, salto al contenido y navegación según el rol.                                 |

Se mantuvieron los contratos públicos y los identificadores de prueba existentes. Se añadió una regresión para que Leaflet no vuelva a encuadrar todo el campus al actualizar la selección. La prueba web espera al centrado del aviso antes de pulsar su marcador. Las pruebas utilizan respuestas controladas y no requieren descargar teselas.

## Reproducción

Con Node 26.13.1 y npm 11.20.0, desde la raíz del repositorio (`main` con los cortes integrados hasta `dce6df8`) y con los navegadores de Playwright instalados, ejecutar por separado los siguientes pasos.

```sh
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run test:ci
npm run test:scripts
npm run admin:test
npm run admin:build
npm run test:admin-web
npm run export:web
npm run test:web -- --browsers chromium,firefox,webkit
```

## Resultados locales

- Jest pasó 208 pruebas en 40 suites. Pasaron también 26 pruebas de administración y 13 de scripts. Lint y tipos correctos en los cuatro paquetes.
- La exportación pública generó nueve rutas. La compilación de administración terminó con una advertencia de Vite por un bloque superior a 500 kB.
- Prettier detectó diferencias en la copia de Windows con CRLF. El formato se comprobó sobre los archivos versionados con LF, sin reformatear archivos ajenos al sprint.
- Durante las ejecuciones simultáneas hubo tiempos de espera en Jest y al abrir Avisos en Firefox. Las repeticiones por separado pasaron con los límites originales.

| Motor                                  | 1280 × 800 | 390 × 844 | 320 × 640 |
| -------------------------------------- | ---------- | --------- | --------- |
| Chromium 159.0.8154.6                  | Correcto   | Correcto  | Correcto  |
| Firefox 159.0                          | Correcto   | Correcto  | Correcto  |
| WebKit 27.2                            | Correcto   | Correcto  | Correcto  |
| Administración en Chromium, tres roles | Correcto   | Correcto  | Correcto  |

## Teclado y ampliación

- Cliente público. Desde ubicación, Tab lleva al control de mapa/lista con contorno visible. Mayús+Tab vuelve a ubicación. Tab y Entrar abren la lista textual de lugares. Entrar permite volver al mapa. Se comprueban también los flujos de búsqueda, ruta, incidencias, avisos, cuenta y ayuda.
- Administración. Con sesiones simuladas de administrador y gestor, Tab y Entrar permiten saltar al contenido. Tab, Entrar, Mayús+Tab y Espacio cambian la sección activa. Solo el administrador ve cuentas y auditoría. Una cuenta ordinaria recibe acceso restringido.
- Se comprueba el ancho de página en las tres ventanas y se duplica el tamaño del texto en vistas seleccionadas del cliente y en la cola administrativa. Esta simulación no cubre todos los ajustes de zoom del navegador ni todas las combinaciones de contenido.

## Revisión tras integrar 14.4 · 16/12/2026

Los cortes 14.2, 14.3 y 14.4 se integraron mediante [#129](https://github.com/ddavid07/UniMovil/pull/129), [#130](https://github.com/ddavid07/UniMovil/pull/130) y [#131](https://github.com/ddavid07/UniMovil/pull/131). En `main` (`04b1954`) pasaron la [CI y la matriz web](https://github.com/ddavid07/UniMovil/actions/runs/49677484304) y [CodeQL](https://github.com/ddavid07/UniMovil/actions/runs/49677484996). Se comprobó la compilación Android y la de iOS para simulador. La [ejecución nativa](https://github.com/ddavid07/UniMovil/actions/runs/49677484359) registra por separado la instalación y el arranque en el simulador de iPhone.

### Correcciones y pruebas de la rama de seguimiento

La revisión de HU-095 detectó que los filtros tapaban el error del mapa, que Espacio no accionaba algunos controles y que Entrar no activaba «Volver al campus». En Avisos tampoco se exponía la pestaña seleccionada. Se separaron filtros, aviso y mapa, se añadió soporte de teclado a controles web con roles accesibles y se hizo explícito el estado de selección. Se conservaron los contratos, los roles y los `testID`.

En `a6340bd` pasaron las 208 pruebas de `test:ci` (40 suites), `test:web` y las nueve combinaciones de `test:web:matrix` indicadas en la tabla. También pasaron 26 pruebas de administración y 13 de scripts. En una ejecución anterior, Chromium a 320 px agotó el tiempo de espera al volver del mapa a Avisos. La prueba ahora comprueba que el marcador seleccionado está visible y centrado dentro de un mapa con dimensiones positivas antes de pulsarlo. Se mantuvieron el clic, la comprobación de destino y los tiempos de espera originales.

La [primera ejecución de la PR #133](https://github.com/ddavid07/UniMovil/actions/runs/49680777790/job/153029186206) volvió a fallar en Chromium a 320 × 640. En una prueba dirigida de Avisos se reprodujo el fallo en 4 de 18 intentos. Al pulsar el marcador, Leaflet enfocaba el mapa y desplazaba la vista antes de soltar el botón. El clic terminaba fuera del marcador. Se corrigió el foco con `preventScroll` y se retiró el desplazamiento artificial de la prueba. Se mantuvieron el clic real, la comprobación de la URL y el detalle del aviso. Pasaron 18 de 18 repeticiones del recorrido corregido, las 208 pruebas de Jest, `test:web` en los tres tamaños y las nueve combinaciones de `test:web:matrix`.

### Recorrido con teclado y zoom real

En Chromium 159.0.8154.6 se usó un perfil de prueba, datos simulados y teselas bloqueadas. Se aplicó el zoom del navegador al 200 % sobre 1280 × 800 y se verificó un área útil de 640 × 400 píxeles CSS. Se enviaron pulsaciones desde Playwright sin ratón y se revisaron las capturas. Este recorrido complementa las pruebas automáticas de texto ampliado.

1. Desde el campus, recorrer Ayuda, Cuenta, Incidencias y Avisos con Tab. Activar «Volver al campus» con Entrar desde cada pantalla y comprobar que reaparece el buscador.
2. Buscar una biblioteca, abrir «Cómo llegar», elegir Farmacia como origen y Medicina como destino. Alternar mapa y lista, abrir la ficha y comprobar el acceso a la ruta.
3. En Avisos, seleccionar «Cierre o restricción» con Espacio y volver a «Todas» con la flecha izquierda. En Incidencias, seleccionar «En revisión» y volver a «Recibida». Comprobar el foco en el selector de idioma de Cuenta.
4. Llegar a «Reintentar mapa» con Tab. Verificar que se puede leer el error sin que lo tapen los filtros. Repetir a 320 × 640 con zoom al 100 %.
5. En administración, con sesión simulada de gestor, saltar al contenido, abrir Avisos y volver a la cola mediante Tab, Mayús+Tab, Entrar y Espacio.

Se comprobó el foco visible en [la pestaña de Avisos](../../assets/sprint-14/notice-focus-200.png) y en [el botón de reintento del mapa](../../assets/sprint-14/map-retry-200.png). En esas vistas el ancho del documento coincidió con el de la ventana.

### Cobertura completa de pantallas secundarias y auditoría `>= 12 px` · 18/12/2026

Para cerrar las brechas visuales residuales tras cruzar el Sprint 13 (`#128`) con los cortes `14.1`–`14.4` y `#136`:

- **Pantallas y subvistas secundarias unificadas (`HU-100.1`, `HU-100.3`, `HU-100.4`):** se migraron `HelpScreen.tsx` (`/help`), `ResetPasswordScreen.tsx` (`/reset-password`), `AuthCallbackScreen.tsx` (`/auth/callback`) e `IncidentFollowUp.tsx` a `ScreenShell`, `SurfaceCard`, `ActionButton`, `StateBanner` y tokens semánticos (`brandSoft`, `dangerSoft`/`dangerText`, `successSoft`/`successText`, `warningSoft`/`warningText`, `controlBorder >= 3:1`), eliminando el único texto inferior a `12 px` restante en el cliente (`10 px` en `/help`) y los colores hexadecimales residuales en `AccountScreen.tsx`, `CampusScreen.tsx` y `PlaceCategoryFilters.tsx`.
- **Auditoría automatizada de suelo tipográfico y contraste AA:** se incorporaron `apps/mobile/src/shared/ui/design-tokens-audit.test.ts` y `scripts/test/design-tokens.spec.mjs`, que verifican automáticamente la ausencia de tamaños `< 12 px` en todos los archivos de `apps/mobile/src` y `apps/admin/src`, además de ratios WCAG 2.2 AA (`>= 4,5:1` en texto sobre fondos suaves y `>= 3:1` en `controlBorder`).
- **Resultados verificados tras la ampliación:**
  - `npm run lint` y `npm run typecheck` (4 workspaces): en verde.
  - `npm run test:ci`: **44 suites / 230 pruebas** Jest en verde (incluidas las nuevas suites `ResetPasswordScreen.test.tsx`, `AuthCallbackScreen.test.tsx`, `IncidentFollowUp.test.tsx`, `design-tokens-audit.test.ts` y la ampliación de `HelpScreen.test.tsx`).
  - `npm run test:scripts`: **4 archivos / 14 pruebas** en verde; `npm run admin:test`: **27 pruebas** en verde; `npm run api:test`: **104 pruebas** en verde.
  - `npm run export:web`, `npm run admin:build` y `npm run build:verify -- --require-dist`: en verde (`9` rutas estáticas).
  - `npm run test:web` y `npm run test:admin-web`: en verde en `1280 × 800`, `390 × 844` y `320 × 640`, incluyendo comprobación de texto al `200 %` (`checkDoubledText`), ausencia de desbordamiento horizontal y navegación por teclado (`Enter`) en `/help` y `/reset-password`.

## Evidencia del incremento integrado

El 18/12/2026 se comprobaron las ejecuciones de GitHub Actions de [`dce6df8`](https://github.com/ddavid07/UniMovil/commit/dce6df8f02d700d43b74bb3cdf94a637bb6d2e81), tras integrar la [PR #140](https://github.com/ddavid07/UniMovil/pull/140). Los resultados siguientes corresponden a ese commit de `main`.

| Superficie            | Comprobación y resultado                                                                                                                                                 | Evidencia                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calidad e integración | Pasaron formato, lint, tipos, pruebas de scripts, Jest, API, integración con Supabase local, administración, compatibilidad Expo y comparación de dos exportaciones web. | [CI](https://github.com/ddavid07/UniMovil/actions/runs/50277630865/job/155075477746)                                                                                                                             |
| Navegador             | Pasaron Chromium, Firefox y WebKit a 1280 × 800, 390 × 844 y 320 × 640. En Chromium también pasaron teclado y visibilidad por rol en administración.                     | [Chromium y administración](https://github.com/ddavid07/UniMovil/actions/runs/50277630865/job/155075477746) y [Firefox y WebKit](https://github.com/ddavid07/UniMovil/actions/runs/50277630865/job/155075477271) |
| Android               | Gradle generó el APK de depuración desde una preparación limpia.                                                                                                         | [Compilación Android](https://github.com/ddavid07/UniMovil/actions/runs/50277630787/job/155075476370)                                                                                                            |
| iOS                   | Xcode compiló la aplicación y se completó el paso de instalación y arranque en el simulador de iPhone.                                                                   | [Compilación y simulador](https://github.com/ddavid07/UniMovil/actions/runs/50277630787/job/155075476794)                                                                                                        |
| Análisis estático     | Finalizó correctamente el análisis de TypeScript.                                                                                                                        | [CodeQL](https://github.com/ddavid07/UniMovil/actions/runs/50277630864/job/155075476530)                                                                                                                         |

En la comprobación local del 18/12/2026 pasaron 14 pruebas de scripts, 27 de administración y 104 de la API. La primera ejecución de `test:ci` superó los cinco segundos en una prueba de `ResetPasswordScreen`. Al repetir la suite completa con el mismo límite pasaron las 230 pruebas de 44 suites. La evidencia web y nativa de la tabla procede de CI.

## Recorrido nativo pendiente

En el equipo Windows de verificación no se detectaron dispositivos Android o iOS conectados. Quedan pendientes los dos recorridos de T8. En cada dispositivo, usar una compilación del commit identificado, activar el lector del sistema y repetir con el texto ampliado. Emplear datos de prueba y evitar incluir credenciales o información personal en las evidencias.

| Paso                                                                                                            | Resultado que se debe comprobar                                                                                                               | Criterios                        |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Abrir sin conceder ubicación. Alternar mapa y lista, buscar un lugar, abrir su ficha y consultar «Cómo llegar». | Se anuncian nombres y acciones en orden. Es posible consultar la ruta como texto. Los símbolos se distinguen y se conserva la atribución OSM. | HU-010, HU-095.1/.4/.5, HU-100.2 |
| Cambiar una categoría en Avisos y un estado en Incidencias. Volver al campus.                                   | El lector comunica la selección, los cambios y el estado vacío. El foco vuelve a un control utilizable.                                       | HU-095.3/.4, HU-100.3/.4         |
| Recorrer Ayuda y Cuenta con texto ampliado y comprobar un error recuperable del mapa.                           | Se pueden leer los mensajes y activar las acciones sin recortes. Se anuncia el error y se alcanza «Reintentar mapa».                          | HU-095.2/.4, HU-100.1/.3/.4      |

Registrar por separado fecha, versión del sistema, modelo de dispositivo, commit, lector y ajuste de texto, pasos, resultado observado y evidencia. Si falla un paso, enlazar el defecto al criterio y repetirlo tras corregirlo.

| Plataforma     | Lector    | Resultado    |
| -------------- | --------- | ------------ |
| Android físico | TalkBack  | Sin ejecutar |
| iPhone físico  | VoiceOver | Sin ejecutar |

El zoom web y el arranque en simulador no validan estos recorridos. El Product Owner aceptó el cierre del Sprint 14 el 18/12/2026 con excepción limitada: `HU-095.4` y la comprobación nativa de `HU-100.2` permanecen abiertas. La decisión, el riesgo aceptado y el seguimiento están en [Aceptación del Product Owner](README.md#aceptación-del-product-owner-18122026). Los resultados de TalkBack y VoiceOver continúan como «Sin ejecutar» hasta completar la prueba en dispositivos físicos.

Se aplica el [temario](../../assets/course-materials/) separando la evidencia técnica de la [Definición de Terminado](../../methodology/definition-of-done.md) (tema 3.1, p. 51), añadiendo regresiones ante defectos (tema 6, p. 11) y registrando medidas, limitaciones y configuración por incremento (temas 7.5, p. 7 y 7.7).
