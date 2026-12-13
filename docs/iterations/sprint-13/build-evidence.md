# Sprint 13 · Evidencia de builds y navegadores

Comprobación local del 13/12/2026 en Windows sobre la base `af65cf8` con los cambios de esta rama. UniMovil 0.1.0, Node 26.13.1 y npm 11.20.0. Se usaron las dependencias instaladas. La instalación limpia en CI queda pendiente.

## Resultados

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

El [workflow nativo](../../../.github/workflows/native-builds.yml) prevé un APK debug de Gradle y una aplicación Release para simulador iOS. Comprueba los permisos antes y después de compilar. El resultado de lanzar la aplicación mediante `simctl` se registra aparte. En esta máquina faltan Android SDK y Xcode. Se comprobó que la verificación rechaza el manifiesto ausente en ambas plataformas.

Tras ejecutar [CI](../../../.github/workflows/ci.yml) y el workflow nativo, registrar el commit, enlaces de ejecución y resultados de cada job. Los informes se conservan 14 días en `ci-web-build-evidence`, `ci-browser-matrix-evidence`, `android-native-build-evidence` e `ios-simulator-build-evidence`. Verificar que se generaron los informes finales, además de los de prebuild. Siguen pendientes la ejecución nativa, los recorridos interactivos en Android e iOS y la validación con lectores de pantalla. T8 permanece abierta.
