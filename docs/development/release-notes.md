# Notas de versión y entrega académica (`0.1.0`)

- **Versión del artefacto:** `0.1.0` (sincronizada entre `package.json`, los cuatro workspaces y `apps/mobile/app.json`, verificada por `npm run build:verify` y `apps/api/test/upgrade-migration.spec.ts`).
- **Estado del artefacto:** **Snapshot académico de una compilación candidata** (`academic_handoff`; `/help` conserva el estado `development_candidate`). No constituye una versión publicada en tiendas ni autoriza despliegue público u operación con datos reales.
- **Fecha de corte:** 18 de diciembre de 2026 (`Sprint 14`).
- **Release de GitHub:** [UniMovil 0.1.0 — entrega académica](https://github.com/ddavid07/UniMovil/releases/tag/v0.1.0).
- **Consulta en la aplicación:** ruta `/help` (`apps/mobile/src/features/help/HelpScreen.tsx`) y módulo empaquetado sin dependencia de red `apps/mobile/src/shared/version-info/index.ts` (las notas empaquetadas en dicho módulo conservan la fecha de corte del Sprint 13, `2026-12-13`, sin el apartado del Sprint 14).

---

## 1. Cambios integrados y verificados en `0.1.0`

1. **Mapa, búsqueda pública y cliente web adaptable (`Sprints 1–3`, `10`, `13`):**
   - Mapa interactivo del Campus de Moncloa con MapLibre en móvil y Leaflet en navegador, polígono aproximado OSM, búsqueda local, categorías dinámicas ordenadas, consulta puntual de ubicación en primer plano (`ADR-0009`) y vista textual «Lista» operable con teclado y lector de pantalla.
   - Matriz web automatizada en `1280 × 800`, `390 × 844` y `320 × 640` sobre Chromium, Firefox y WebKit (`npm run test:web:matrix`, `ADR-0024`).
2. **Rutas peatonales, transporte estático EMT/manual y accesibilidad (`Sprints 3–5`, `10–11`, `13`):**
   - Cálculo local de rutas a pie sobre grafo OSM con distancia, duración estimada, indicaciones paso a paso y advertencia ante avisos/restricciones activos (`ADR-0012`, `ADR-0019`).
   - Consulta de líneas, paradas y salidas programadas desde snapshot GTFS de EMT Madrid o registros manuales con cuatro fechas de vigencia y etiquetas explícitas (`Provisional` / `Confirmado` / `Vigencia vencida`, `ADR-0013`, `ADR-0021`).
   - Recursos de movilidad con estados de certeza `ADR-0017` y preferencia de sesión para evitar tramos cartografiados como escaleras.
3. **Cuentas, personalización privada, enlaces compartidos y buzón de avisos (`Sprints 6`, `12`):**
   - Autenticación con Supabase Auth (SecureStore en móvil y BFF con cookie segura + CSRF + `Cache-Control: no-store` en web), aislamiento RLS por propietario, perfil mínimo, favoritos, preferencias de movilidad e idioma/unidades (`es`/`en`, métrico/imperial, `24h`/`12h`), hasta 50 rutas guardadas, historial de hasta 30 entradas con `opt-out`, enlaces públicos versionados `v=1` sin PII y buzón privado de hasta 100 avisos idempotentes con presentación local opcional (`ADR-0015`, `ADR-0022`, `ADR-0023`).
4. **Incidencias, avisos oficiales y panel administrativo (`Sprints 7–11`):**
   - Comunicación privada de incidencias con ubicación manual, limpieza EXIF en hasta 3 imágenes privadas, reintento seguro con `Idempotency-Key`, conservación de borradores y seguimiento propio (`ADR-0016`, `ADR-0018`).
   - Aplicación administrativa separada (`apps/admin`) con control de roles en servidor (`manager`/`admin`), protección del último administrador activo, moderación, avisos oficiales, catálogo, accesibilidad, importación atómica GTFS, salud de fuentes y auditoría inmutable (`ADR-0020`, `ADR-0021`).
5. **Resiliencia, accesibilidad transversal, ayuda y preparación de builds (`Sprint 13`):**
   - Contrato normalizado de errores (`packages/contracts/src/errors.ts`), filtro global HTTP sin exposición de trazas (`HU-094`) y componente accesible `StateBanner` diferenciando falta de red, servicio no disponible, permisos, validación, estado vacío y vigencia del dato.
   - Revisión de contraste WCAG 2.2 AA (`>= 4,5:1` en tokens semánticos), anuncios dinámicos, tablas y `skip-link` en `apps/admin`, redistribución a `320 px` CSS y alternativas textuales al mapa (`HU-095`).
   - Pantalla `/help` con preguntas frecuentes bilingües (`es`/`en`), versión derivada de `app.json`, aviso explícito de compilación candidata y notas de versión empaquetadas (`HU-096`, `HU-098`).
   - Verificación reproducible de builds (`npm run build:verify`) y compilación nativa limpia en CI para Android (`assembleDebug`) y simulador iOS (`xcodebuild` + `simctl`, `ADR-0024`).
6. **Coherencia visual, navegación y verificación del Sprint 14:**
   - Tokens semánticos, superficies, estados y tipografía mínima de `12 px`; contraste AA y navegación por teclado en el cliente móvil/web y la aplicación administrativa (`HU-100`, `HU-095`).
   - Ayuda, recuperación de contraseña, callback de autenticación y seguimiento de incidencias usan los primitivos compartidos; las auditorías automatizadas de tokens, contraste y suelo tipográfico pasan.
   - La CI sobre el incremento de código `dce6df8` verificó pruebas unitarias, API, administración y scripts; matriz Chromium/Firefox/WebKit; APK debug Android; y compilación, instalación y arranque en simulador iOS. `HU-095.4` y la comprobación nativa de mapa de `HU-100.2` permanecen abiertas.

---

## 2. Conservación de datos al actualizar (`HU-098.4`)

- **Esquema y persistencia de servidor:** las migraciones Drizzle `0000`–`0009` (`apps/api/drizzle/`) son estrictamente aditivas sobre las tablas de usuario (`profiles`, `favorites`, `incidents`, `incident_attachments`, `incident_confirmations`, `user_preferences`, `saved_routes`, `recent_history` y `personal_notifications`).
- **Verificación automatizada:**
  - `apps/api/test/upgrade-migration.spec.ts` audita la secuencia monotónica del diario de migraciones y la ausencia de sentencias destructivas (`DROP TABLE`, `TRUNCATE`, `DELETE FROM`) sobre tablas de datos de cuenta.
  - `scripts/test-local-supabase.mjs` ejecuta una migración `drizzle-kit migrate` sobre una base poblada y comprueba que favoritos, preferencias (incluida su revisión), rutas guardadas e incidencias permanecen intactos tras la actualización.
  - `apps/mobile/src/features/help/HelpScreen.test.tsx` verifica que las preferencias locales (`unimovil.presentation_preferences.v1`) se conservan y sanean campos desconocidos sin borrar la selección previa del usuario.
- **Límite actual:** la comprobación manual de instalación sobre una versión previa en dispositivos físicos Android e iOS permanece separada como paso previo a cualquier distribución en tiendas.

---

## 3. Revisión de licencias, procedencia, dependencias y entorno (`T9`)

| Ámbito                              | Estado comprobado en el repositorio                                                                                                                                                                                                                                                                                                                                        | Referencia                                                                                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Licencia del código**             | Código propio distribuido bajo `Apache-2.0`.                                                                                                                                                                                                                                                                                                                               | [`LICENSE`](../../LICENSE)                                                                                                                                 |
| **Cartografía y grafo OSM**         | Catálogo base (`2026-11-23`), delimitación (`way 30648317`, `2026-11-24`) y red peatonal (`2026-11-25`) bajo `ODbL 1.0`, con atribución visible y política de teselas sin precarga ni modo offline (`ADR-0007`).                                                                                                                                                           | [`data-sources.md`](data-sources.md)                                                                                                                       |
| **Transporte EMT Madrid**           | Snapshot GTFS oficial (`2026-11-25`, disponibilidad revisada `2026-12-02`) bajo `Open Data Commons Attribution License (ODC-By)`.                                                                                                                                                                                                                                          | [`data-sources.md`](data-sources.md)                                                                                                                       |
| **Marca institucional UCM**         | Logotipo oficial y Pantone 200 (`#B71234`) conservados sin alteración para fines académicos; excluidos expresamente de la licencia `Apache-2.0` del código.                                                                                                                                                                                                                | [`docs/assets/README.md`](../assets/README.md)                                                                                                             |
| **Dependencias y grafo/SBOM**       | Versiones exactas fijadas en `package-lock.json` (hash SHA-256 verificado por `build:verify`), revisión automática en PR con `actions/dependency-review-action` (`fail-on-severity: high` sobre el grafo de dependencias de GitHub) y Dependabot activo. Las alertas abiertas en `main` y las PRs de actualización en curso se gestionan de forma transparente en `RG-07`. | [`.github/workflows/dependency-review.yml`](../../.github/workflows/dependency-review.yml) · [`risk-management-plan.md`](../risks/risk-management-plan.md) |
| **Variables de entorno y secretos** | `.env.example` declara las 13 claves requeridas sin valores secretos; `npm run build:verify` comprueba ausencia de patrones de credenciales, rutas locales absolutas y acciones sin SHA completo de 40 caracteres en `.github/workflows/*.yml`.                                                                                                                            | [`.env.example`](../../.env.example) · [`scripts/lib/reproducible-build.mjs`](../../scripts/lib/reproducible-build.mjs)                                    |

---

## 4. Límites vigentes, criterios abiertos y exclusiones (`T10`)

- **Canal de soporte no configurado (`HU-096.3`, `HU-096.4`):** no existe un canal institucional ni acuerdo de tiempos de respuesta aprobados. `/help` informa explícitamente de esta ausencia sin publicar correos personales ni enlaces a GitHub, y mantiene preparada y probada la validación/redacción sin credenciales (`resolveApprovedSupportChannel`, `sanitizeTechnicalReportText`) para cuando se autorice un destino responsable. `HU-096` permanece abierta en esos dos criterios.
- **Validación manual interactiva (`HU-095.4`, `HU-100.2`, `HU-098.4`, `T8`):** aunque CI verificó la matriz web (Chromium, Firefox y WebKit), la compilación del APK debug de Android y la compilación + arranque en simulador iOS (`PR #117` y `PR #140` / `dce6df8`), siguen pendientes de ejecución y registro manual los recorridos interactivos completos con TalkBack y VoiceOver (`HU-095.4`), la inspección nativa del mapa (`HU-100.2`), Safari real y la instalación física app-sobre-app (`HU-098.4`).
- **Criterios abiertos y exclusiones confirmadas de esta entrega:** `HU-024` (abierta hasta contar con atributos de accesibilidad de campo confirmados en todos los tramos), `HU-097` (abierta como cobertura transversal de auditoría para dominios futuros), y `HU-028` (llegadas en tiempo real), `HU-078` y `HU-079` (estadísticas y exportación), fuera del alcance de esta versión.
- **Operación real no habilitada (`RG-06`):** no hay proveedor de teselas para producción, proyecto Supabase remoto, SMTP institucional ni proceso operativo de moderación configurados.
