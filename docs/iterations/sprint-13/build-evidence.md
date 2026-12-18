# Sprint 13 · Evidencia de builds y navegadores

Comprobación local del 13/12/2026 en Windows sobre la base `af65cf8` con los cambios de esa rama. UniMovil 0.1.0, Node 26.13.1 y npm 11.20.0. Se usaron las dependencias instaladas; aquella ejecución local no fue una instalación limpia. Los builds limpios y checks de CI se verificaron posteriormente en la PR #117.

## Resultados locales

| Salida                  | Resultado local                                                               | SHA-256 del árbol                                                  |
| ----------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Web estática            | 44 archivos, mismo resumen en tres exportaciones con identificadores estables | `ba53504f4a744764cd81362aa0e4c773516e45730acd9acd8f6c1fa17dec1571` |
| Administración          | 3 archivos                                                                    | `7cf1d225ee34c203f0c4e9c8e9c14d133a6a0edebbc6f9d82fdce19dc2e040ba` |
| Android, exportación JS | 32 archivos                                                                   | `75bd9130d9ec03b4920dd2c4e0347308aefb9c79173fbb2e32f0f51740a037dc` |
| iOS, exportación JS     | 29 archivos                                                                   | `c6b942a214bb0e633492ae755a5f3353b28623135592632f3a457a1f0de583e1` |

El resumen combina las rutas relativas ordenadas y los hashes del contenido. Las primeras exportaciones web diferían en los identificadores numéricos de Metro. El script de la raíz aplica `EXPO_USE_METRO_REQUIRE=1` a la web. La comparación solo acredita repetibilidad en el mismo entorno y con las mismas variables públicas.

## Reproducción desde la raíz

```bash
npm ci
npm run test:scripts
npm run admin:build
npm run export:android
npm run export:ios
npm run export:web
npm run build:verify -- --require-dist --write tmp/first.json
npm run export:web
npm run build:verify -- --require-dist --write tmp/second.json
node -e "require('node:assert/strict').deepEqual(require('./tmp/first.json'),require('./tmp/second.json'))"
npx playwright install chromium firefox webkit
npm run test:web:matrix -- --report tmp/web.json
```

La exportación web va al final porque las tres plataformas usan `apps/mobile/dist`. Para conservar salidas separadas se usó `npm exec --workspace=@unimovil/mobile -- expo export --platform android --output-dir ../../tmp/s13-output/dist/android` y el equivalente para iOS. Los informes omiten credenciales, rutas de usuario y trazas.

## Matriz de Playwright

| Motor en Windows      | 1280 × 800 | 390 × 844 | 320 × 640 |
| --------------------- | ---------- | --------- | --------- |
| Chromium 159.0.8154.6 | Pasa       | Pasa      | Pasa      |
| Firefox 159.0         | Pasa       | Pasa      | Pasa      |
| WebKit 27.2           | Pasa       | Pasa      | Pasa      |

## Alcance de T8

Los recorridos cubren mapa y alternativa textual, búsqueda, rutas, transporte, incidencias, avisos y cuenta con datos de prueba. A 320 px en Firefox y WebKit, el botón «Lista» interceptó el clic sobre el marcador de Isaac Peral. La prueba selecciona la parada por su etiqueta en el listado de la línea 44. Queda pendiente comprobar la interacción directa con ese marcador. WebKit no acredita Safari.

## Resultados de GitHub Actions

El 13/12/2026 se integró la [PR #117](https://github.com/ddavid07/UniMovil/pull/117) en `main` como [`8250841`](https://github.com/ddavid07/UniMovil/commit/825084100061b7e329171f7815217d9ba5ca5ad3). Las ejecuciones siguientes corresponden a la revisión `e80f28d` de la PR.

- **[CI web](https://github.com/ddavid07/UniMovil/actions/runs/49144283715)**. Pasaron la comparación de dos exportaciones web y los recorridos de Chromium, Firefox y WebKit en los tres tamaños. GitHub registró los artefactos `ci-web-build-evidence` y `ci-browser-matrix-evidence`.
- **[Builds nativos](https://github.com/ddavid07/UniMovil/actions/runs/49144283591)**. Gradle generó el APK debug de Android. Xcode compiló la aplicación Release para el simulador iOS y `simctl` la instaló y lanzó correctamente. Pasaron las comprobaciones de permisos y la recogida de evidencias. GitHub registró `android-native-build-evidence` e `ios-simulator-build-evidence`.

Los workflows conservan los informes durante 14 días. La compilación de Android no prueba el arranque del APK. El lanzamiento en iOS no acredita un recorrido funcional completo.

En los [checks de la PR](https://github.com/ddavid07/UniMovil/pull/117/checks) también pasaron el análisis de TypeScript y la revisión de dependencias. CodeQL concluyó con estado neutro.

## Verificación posterior y límites aceptados

La [PR #133](https://github.com/ddavid07/UniMovil/pull/133) amplía la verificación web con teclado, ampliación real al `200 %` y recorridos en Chromium, Firefox y WebKit a `1280 × 800`, `390 × 844` y `320 × 640`. Sus checks de calidad, análisis TypeScript, revisión de dependencias, matriz web y builds nativos Android/iOS pasaron. Esta evidencia posterior complementa los builds limpios y la matriz registrados en #117; no acredita Safari real ni un recorrido de lector de pantalla en dispositivo.

El 16/12/2026, con Node `26.13.1` y npm `11.20.0`, `npm run export:web` generó las nueve rutas estáticas. En Chromium, el smoke web pasó a `1280 × 800`, `390 × 844` y `320 × 640`, incluida la nueva pulsación directa del marcador de Isaac Peral. La ejecución local no pudo lanzar Firefox ni WebKit porque sus binarios de Playwright no estaban instalados; la matriz completa se verificó en CI sobre la PR de cierre `#134` (`513a1e4`) antes de integrarla en `main`.

El Product Owner aceptó el cierre del Sprint 13 el 16/12/2026 con estas comprobaciones pendientes: TalkBack/VoiceOver en dispositivos y actualización física app-sobre-app antes de distribuir. La PR `#134` (`513a1e4`) integró la pulsación automatizada directa sobre el marcador de Isaac Peral con sus checks en verde. Los criterios nativos relacionados permanecen abiertos en el [backlog](../../backlog/product-backlog.md); no se presentan como verificados.
