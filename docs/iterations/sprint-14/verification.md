# Sprint 14 · Verificación de los cortes 14.2 a 14.4

El 15 de diciembre de 2026 se comprobó en Windows el incremento conjunto sobre `41887c7`. La evidencia corresponde al trabajo de desarrollo de [T3 a T8](README.md). La aceptación de HU-100 corresponde al Product Owner.

## Orden de revisión

La tabla indica de qué corte partió cada rama. Las PR se dirigen a `main` en orden. Tras integrar #129 y #130, la comparación de 14.4 con `683057e` solo incluye administración, pruebas, CI y documentación.

| Corte y rama                              | Base inicial | Qué revisar                                                                                                                                       |
| ----------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14.2 · codex/sprint-14-campus-map-refresh | main         | HU-010, HU-099 y HU-100.2. Perímetro al 0,035 de opacidad, símbolos diferenciados, ruta, atribución OSM, buscador, lista y «Cómo llegar».         |
| 14.3 · codex/sprint-14-mobile-consistency | 14.2         | HU-095 y HU-100.1, .3 y .4. Primitivos y estados de 14.1 en paneles y pantallas secundarias, aviso «Sin leer» y conservación del destino de ruta. |
| 14.4 · codex/sprint-14-admin-refresh      | 14.3         | HU-095 y HU-100.5. Variables de color, indicador de sección activa, salto al contenido y navegación según el rol.                                 |

Se mantuvieron los contratos públicos y los identificadores de prueba existentes. Se añadió una regresión para que Leaflet no vuelva a encuadrar todo el campus al actualizar la selección. La prueba web espera al centrado del aviso antes de pulsar su marcador. Las pruebas utilizan respuestas controladas y no requieren descargar teselas.

## Reproducción

Con Node 26.13.1 y npm 11.20.0, desde la raíz de la última rama y con los navegadores de Playwright instalados, ejecutar por separado los siguientes pasos.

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

## Límites y seguimiento

Para cerrar T8 queda recorrer manualmente los flujos completos con teclado, comprobar zoom real al 200 %, revisar el mapa en builds Android e iOS y probar TalkBack y VoiceOver. No se certifica conformidad WCAG completa ni se da por aceptado el sprint.

Se aplica el [temario](../../assets/course-materials/) separando la evidencia técnica de la [Definición de Terminado](../../methodology/definition-of-done.md) (tema 3.1, p. 51), añadiendo regresiones ante defectos (tema 6, p. 11) y registrando medidas, limitaciones y configuración por incremento (temas 7.5, p. 7 y 7.7).
