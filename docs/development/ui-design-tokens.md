# Guía de tokens de diseño y criterios visuales AA

Esta guía recoge la referencia visual vigente implantada en el [Sprint 14](../iterations/sprint-14/README.md). Mantiene la identidad universitaria de la UCM, respeta las restricciones cartográficas de [ADR-0007](../adr/0007-development-basemap-provider.md) y [ADR-0011](../adr/0011-public-web-client-and-map-renderer.md) y alinea la interfaz móvil, web y administrativa con los criterios WCAG 2.2 nivel AA de `HU-095`.

---

## 1. Paleta verificada WCAG 2.2 AA

En `apps/mobile/src/shared/theme.ts` se conservan las claves existentes (`universityRed`, `googleBlue`, etc.) como alias retrocompatibles y se incorporan los tokens semánticos verificados:

| Token           | Valor     | Uso principal                                               | Contraste de referencia                       |
| --------------- | --------- | ----------------------------------------------------------- | --------------------------------------------- |
| `brand`         | `#B71234` | Identidad UCM en cabecera y acentos institucionales         | `6,67:1` sobre `#FFFFFF`                      |
| `brandStrong`   | `#8F102C` | Enlaces institucionales y acento de marca de alto contraste | `9,22:1` sobre `#FFFFFF`                      |
| `brandSoft`     | `#FCF0F3` | Fondos institucionales discretos                            | Base clara para `brandStrong`                 |
| `primary`       | `#1557B0` | Acción principal en mapa, rutas activas y foco visible      | `6,95:1` sobre `#FFFFFF` (`6,06:1` soft)      |
| `primarySoft`   | `#E8F0FE` | Fondo de elemento seleccionado y acciones tonales           | Base clara para `primary`                     |
| `ink`           | `#202124` | Texto principal                                             | `16,10:1` sobre `#FFFFFF`                     |
| `muted`         | `#5F6368` | Texto secundario y metadatos                                | `5,74:1` sobre `#F8F9FA`                      |
| `canvas`        | `#F6F8FB` | Fondo general de aplicación                                 | —                                             |
| `surface`       | `#FFFFFF` | Tarjetas, paneles, buscador y controles flotantes           | —                                             |
| `surfaceAlt`    | `#F8F9FA` | Superficies secundarias y bloques informativos              | —                                             |
| `divider`       | `#E5E9F0` | Separadores decorativos y divisores entre filas             | —                                             |
| `controlBorder` | `#667085` | Bordes de inputs, chips y controles que exigen contraste AA | `4,97:1` sobre `#FFFFFF` (`>= 3:1` SC 1.4.11) |
| `focusRing`     | `#1557B0` | Anillo de foco por teclado (`outline: 3px solid`)           | `6,95:1` sobre `#FFFFFF`                      |
| `successText`   | `#166534` | Mensajes de confirmación y estado válido                    | `6,36:1` sobre `successSoft` (`#E8F5EE`)      |
| `dangerText`    | `#9B1C31` | Errores reales y acciones destructivas                      | `6,87:1` sobre `dangerSoft` (`#FCE8EC`)       |
| `warningText`   | `#92400E` | Advertencias de vigencia, antigüedad o restricción parcial  | `6,37:1` sobre `warningSoft` (`#FEF3C7`)      |

### Reglas de uso del color

- **Granate UCM (`brand` / `brandStrong`):** reservado para identidad institucional, marca en cabecera y acentos puntuales. No teñir botones secundarios genéricos con rosa (`#F2E3E7`).
- **Azul cartográfico (`primary`):** acción principal en mapa, rutas activas, selección de resultados y estado `:focus-visible`.
- **Rojo de peligro (`dangerText` / `dangerSoft`):** exclusivo para errores reales, restricciones críticas y acciones destructivas (eliminar cuenta, borrar historial o descartar cambios). **Nunca** debe usarse para indicar ausencia de datos o estados «información desconocida» (como atributos de accesibilidad sin confirmar en `MobilityResourcesPanel`).

---

## 2. Tipografía, espaciado, radios y elevación

Se utiliza la tipografía nativa del sistema sin añadir fuentes externas.

- **Escala tipográfica (suelo mínimo `12 px`):**
  - `caption`: `12 / 18`, peso `400` (suelo mínimo para metadatos, distancias secundarias y atribución; sustituye tamaños anteriores de `9–11 px`).
  - `secondary`: `14 / 20`, peso `400`.
  - `body`: `16 / 24`, peso `400`.
  - `action`: `15 / 22`, peso `600`.
  - `heading`: `18 / 26`, peso `600`.
  - `title`: `24 / 32`, peso `700`.
- **Reglas de reflow y zoom (`200 %` / `320 px`):** evitar el abuso de `fontWeight: '800'` y evitar `height` fijos en textos, chips o contadores (`minHeight` + `paddingVertical` en su lugar) para permitir la ampliación de texto al `200 %` sin recortes ni solapamientos. El cumplimiento del suelo `>= 12 px` y de los ratios AA de tokens se audita automáticamente mediante `apps/mobile/src/shared/ui/design-tokens-audit.test.ts` y `scripts/test/design-tokens.spec.mjs`.
- **Espaciado (`spacing`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `xxl: 24`, `section: 32`.
- **Radios (`radius`):** `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`, `pill: 999`.
- **Elevación en 3 niveles:**
  - `flat` (opacidad `0`, elevación `0`): listas y secciones interiores.
  - `raised` (opacidad `0,08`, radio `6`, offset `0, 2`, elevación `2`): buscador y controles de mapa.
  - `floating` (opacidad `0,12`, radio `12`, offset `0, 4`, elevación `4`): paneles superpuestos y hojas modales/inferiores.

---

## 3. Primitivos UI base (`apps/mobile/src/shared/ui/`)

Para evitar duplicar estilos y prescindir de librerías UI pesadas, los componentes base se reducen a cinco primitivos ligeros (más la adaptación visual de `StateBanner` en `apps/mobile/src/shared/errors/index.tsx`):

| Primitivo            | Responsabilidad                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `SurfaceCard`        | Contenedor estándar con fondo `surface`/`surfaceAlt`, radios y elevación coherentes.                           |
| `ActionButton`       | Botón accesible con variantes `primary`, `tonal`, `outline`, `ghost` y `danger` (`minHeight >= 44` en CTA).    |
| `FilterChip`         | Chip seleccionable (`checkbox` o `radio`) con contraste AA en borde y estado activo no solo cromático.         |
| `CollapsibleSection` | Cabecera desplegable uniforme para los paneles de herramientas del mapa (`accessibilityState={{ expanded }}`). |
| `ScreenShell`        | Cabecera de retorno al campus y contenedor centrado adaptable (`maxWidth`) para pantallas secundarias.         |

Todos los primitivos deben propagar `accessibilityLabel`, `accessibilityRole`, `accessibilityState` y `testID`, respetar objetivos táctiles recomendados de `44 × 44` y excluir iconos decorativos del árbol de accesibilidad.

---

## 4. Diferenciación no cromática y paridad con `apps/admin`

- **Cartografía (`CampusMap.tsx`, `LeafletCampusMap.web.tsx`, `leaflet.css`):**
  - El perímetro del campus utiliza un relleno suave (`fillOpacity: 0,035`) manteniendo un contorno granate perceptible.
  - La ruta peatonal activa se dibuja en azul `primary` con halo blanco en web y nativo.
  - Lugares, paradas de autobús, incidencias y avisos se diferencian mediante **forma y símbolo distintos** (sin compartir un círculo con `!` diferenciado únicamente por color) y mantienen contraste `>= 4,5:1` en marcadores con texto.
  - La atribución `© OpenStreetMap contributors` permanece visible (`ADR-0007`).
- **Notificaciones (`NotificationInboxPanel.tsx`):** muestra una etiqueta textual explícita «Sin leer» (visible y en `accessibilityLabel`) además del borde o fondo diferencial.
- **Panel administrativo (`apps/admin/src/styles.css`):** replica los tokens semánticos mediante variables CSS (`--canvas: #f6f8fb`, `--control-border: #667085`, `--focus: #1557b0`, `--brand: #b71234`, etc.) manteniendo la independencia de paquetes entre React Native y React/Vite.
