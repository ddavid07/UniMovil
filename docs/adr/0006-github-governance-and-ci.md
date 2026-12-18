# ADR-0006: gobierno de GitHub, CI y dependencias

- **Estado:** Aceptada
- **Fecha:** 2026-11-23
- **Decisores:** Equipo UniMovil
- **Última verificación de configuración remota:** 2026-12-12
- **Nota de vigencia:** los workflows de CI se ampliaron en [ADR-0024](0024-reproducible-builds-browser-matrix-and-native-ci.md) con el job paralelo `web-browser-matrix` (Firefox y WebKit) y `.github/workflows/native-builds.yml` (Android/simulador iOS), sin cambiar los tres checks requeridos de la inspección remota del `2026-12-12`.

## Contexto

El repositorio es público y contiene código bajo Apache-2.0. Las reglas descritas en documentación no bastan por sí solas para confirmar qué controles están habilitados; por eso se comprueba la configuración efectiva de GitHub por separado. En la fecha de esta última revisión se pudo consultar la protección de `main` y no había rulesets configurados.

## Decisión

### Flujo de cambios

- `main` será la rama estable. No se trabajará directamente sobre ella; cada cambio entrará mediante pull request y deberá superar todos los checks de CI requeridos. **No se exigirá aprobación ni revisión de otra persona para fusionar.**
- Auto-merge con squash es el flujo ordinario descrito por esta decisión: el autor puede activarlo y, cuando CI esté en verde, GitHub fusiona sin esperar una revisión. Una instrucción explícita del Product Owner puede seleccionar merge commit para un cierre o entrega concretos.
- Rebase merge permanecerá deshabilitado. La configuración actual permite merge commits y squash; se impiden el force-push y el borrado de `main`.
- La revisión por otra persona puede hacerse de forma voluntaria, pero nunca será una condición de merge ni un check obligatorio.
- Ramas con prefijos `feat/`, `fix/`, `docs/`, `test/`, `build/` o `ci/`, más una referencia breve a la historia cuando aplique.
- Los PR incluirán objetivo, alcance, historias asociadas, evidencia y lista de comprobaciones ejecutadas. Se incorporarán plantillas de PR y de incidencias.

### CI y seguridad

- CI de pull request y de `main`: instalación reproducible con `npm ci`, formato, ESLint, TypeScript, pruebas disponibles, comprobación de compatibilidad de Expo y exportación de bundles JavaScript Android/iOS y web.
- Los builds nativos completos no se ejecutarán en cada PR durante el Sprint 1; se validarán en el spike y antes de aceptar cambios de plataforma. Se automatizarán cuando la capacidad de CI y su coste estén claros.
- Workflows con permisos mínimos, `timeout-minutes`, concurrencia con cancelación y acciones de terceros fijadas a SHA completo. Los permisos de escritura del token se limitarán a jobs que los necesiten.
- Dependabot semanal para `npm` desde la raíz del monorepo y para GitHub Actions; agrupar actualizaciones patch/minor y mantener las major en PRs separadas para que quien las gestione pueda leer el impacto y los checks. Activar actualizaciones de seguridad.
- Habilitar Dependency Review en PR y CodeQL para TypeScript. Activar secret scanning y push protection donde el plan del repositorio lo permita. No incluir secretos, tokens ni datos personales en workflows, fixtures o logs.
- No se añade Scorecard como control obligatorio del Sprint 1; se reconsiderará si aporta señales accionables al repositorio.

### Aplicación de la configuración remota

Los archivos versionados describen workflows, Dependabot y plantillas. Las reglas de rama y los controles que viven en Settings se verifican por separado. En la comprobación de solo lectura del **12 de diciembre de 2026** se observó:

- `main` tiene protección clásica con checks estrictos y requiere una pull request.
- Los tres checks requeridos son `Quality, platform bundles and web smoke test`, `Analyze TypeScript` y `Review dependency changes`.
- El número de aprobaciones obligatorias es **cero**; se aplica la regla también a administradores.
- No se permiten force-push ni borrado de `main`.
- Auto-merge está habilitado. Merge commits y squash están permitidos; rebase merge está deshabilitado. No se encontraron rulesets.
- Dependabot security updates, secret scanning y secret scanning push protection están habilitados. La detección de patrones de secretos que no son de proveedores está deshabilitada.
- `Analyze TypeScript` (job de `.github/workflows/codeql.yml`) está en la lista de checks requeridos; el contexto del _default setup_ de CodeQL no figura entre esos tres contextos requeridos porque GitHub code scanning default setup figura como `not-configured`.

La protección de rama, sus checks y los métodos de fusión se volvieron a comprobar el 12 de diciembre. Dependabot security updates, secret scanning y push protection se habían comprobado el 26 de noviembre; su estado se debe verificar de nuevo si cambia la configuración. No se modificaron Settings durante estas comprobaciones.

## Alternativas consideradas

- **Pushear directamente a `main`:** descartado porque evita CI, trazabilidad del cambio y la posibilidad de activar auto-merge después de comprobar los checks.
- **Exigir CI de compilación iOS/Android completa en cada PR desde el primer día:** descartado por coste y complejidad de runners; se conserva la verificación nativa como puerta de aceptación del Sprint.
- **Pipelines con permisos amplios o acciones flotantes por tag:** descartados para reducir privilegios y cambios no reproducibles.
- **Actualizar dependencias solo cuando falle el build:** descartado porque acumula riesgo y hace más costosa la actualización.

## Consecuencias

- La comprobación remota más reciente confirma que `main` y los checks requeridos coinciden con esta política. La configuración puede cambiar y debe verificarse de nuevo cuando se modifique.
- No se requiere disponibilidad de otra persona para fusionar un cambio que haya pasado los checks. El autor es responsable de leer el resultado de CI y de activar o completar la fusión.
- Al no ser obligatoria la revisión humana, se reduce una barrera de colaboración, pero también una oportunidad de detectar problemas. CI, pruebas, PRs pequeños y revisión voluntaria siguen disponibles como medidas complementarias.
- El CI inicial solo hará obligatorios checks reproducibles que el workspace implemente.
- Las PR de Dependabot también pasarán por CI y no requerirán aprobación humana; se podrán fusionar automáticamente cuando cumplan las reglas. El equipo atenderá primero las alertas de seguridad.
- Los builds nativos podrían requerir runners macOS o una prueba manual documentada mientras no se disponga de ellos.

## Referencias

- [GitHub Docs: ramas protegidas y checks requeridos](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
- [GitHub Docs: reglas disponibles para rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)
- [Stack actual y configuración histórica de referencia en `main`](https://github.com/ddavid07/UniMovil/tree/main/.github)
