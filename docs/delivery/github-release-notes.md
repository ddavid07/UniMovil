# UniMovil 0.1.0 — Entrega final IS1 (Grupo 8)

Entrega de Ingeniería del Software I, curso 2026–2027, con fecha de corte 18/12/2026. La versión reúne el código, la documentación y la evidencia enlazada de los Sprints 1–14.

[Descargar la memoria](https://github.com/ddavid07/UniMovil/releases/download/entrega-final-2026-final/Memoria-UniMovil.pdf) · [Descargar los anexos](https://github.com/ddavid07/UniMovil/releases/download/entrega-final-2026-final/Anexos-UniMovil.pdf) · [Cobertura por archivo](https://github.com/ddavid07/UniMovil/releases/download/entrega-final-2026-final/mobile-coverage.csv)

## Contenido

- Cliente móvil Android/iOS y cliente público web para mapa y orientación en el Campus de Moncloa.
- API NestJS, aplicación administrativa React/Vite, contratos TypeScript compartidos y entorno local Supabase.
- Catálogo de 70 historias de usuario, Product Backlog, 14 planes/cierres de Sprint, ADR, riesgos, pruebas y memoria de entrega.
- Memoria y anexos en PDF, incluidos los 14 Sprint Backlogs, 70 historias con 359 criterios, las dos RTF recibidas y 13 fichas de riesgo. Se incluyen también el acta de la RTF emitida al Grupo 1 y el informe de la RTF emitida al Grupo 2.
- Balance de las inspecciones de los 14 Sprints y retrospectiva final validada por los cinco integrantes en videollamada. Se mantienen los límites de los registros históricos.
- Cuatro diálogos didácticos simulados y dos casos reales registrados con Antigravity (Sprints 13 y 14) para explicar el refinamiento de instrucciones de IA. Los ejemplos simulados se distinguen explícitamente de las sesiones y resultados comprobados.

## Verificación del incremento

La CI del incremento de código `dce6df8` (PR #140) registró 230 pruebas Jest/44 suites, 104 de API, 27 de administración y 14 de scripts; pasaron los checks de calidad, las exportaciones, integración local Supabase y matriz Chromium/Firefox/WebKit. CI también compiló Android y compiló/instaló/arrancó iOS en simulador. La PR #143 de cierre documental pasó los checks requeridos de calidad/plataformas/navegador y análisis estático. La [evidencia detallada](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/iterations/sprint-14/verification.md) separa estos resultados por ejecución.

El 18/12 se repitieron las 230 pruebas de Jest sobre el código de la PR #147. La medición sobre 81 archivos TypeScript de `apps/mobile/src` alcanzó el 74,65 % de líneas. El CSV adjunto permite revisar cada archivo.

## Límites conocidos

- Falta la hoja escaneada de firmas del acta recibida del Grupo 7. Los planes se distinguen de las actas de eventos Scrum no localizadas.
- `HU-095.4` y la comprobación nativa del mapa de `HU-100.2` siguen abiertas: no se han ejecutado recorridos manuales de TalkBack y VoiceOver en dispositivos físicos.
- Siguen abiertas otras condiciones documentadas de datos de accesibilidad (`HU-024`), canal de soporte institucional (`HU-096.3/.4`), cobertura transversal de auditoría para dominios futuros (`HU-097`) e instalación física sobre versión anterior (`HU-098.4`).
- No hay Supabase gestionado, SMTP institucional, proceso operativo de moderación ni proveedor de teselas seleccionado para producción. No se incluyen credenciales ni se autoriza el uso con datos reales.
- Esta es una entrega académica de código fuente, no un binario de tienda ni un despliegue de producción.

## Documentación y adjuntos

- [Memoria de entrega final](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/delivery/final-report.md)
- [Sprint Reviews y Retrospectiva final](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/delivery/sprint-reviews-and-retrospectives.md)
- [Uso de IA generativa](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/delivery/ai-usage.md)
- [Aportaciones del equipo hasta la PR #149](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/delivery/pull-requests.md)
- [Acta recibida del Grupo 6](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/meetings/2026-11-30-rtf-unimovil-grupo-6.md) y [acta recibida del Grupo 7](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/meetings/2026-11-30-rtf-unimovil-grupo-7.md)
- [Notas de versión del artefacto](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/development/release-notes.md)
- [Acta RTF realizada al Grupo 1](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/meetings/2026-11-27-rtf-grupo-1-app-salud.md)
- [Informe RTF realizado al Grupo 2](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/delivery/attachments/rtf-grupo2.pdf)
- [Instrucciones oficiales de entrega](https://github.com/ddavid07/UniMovil/blob/entrega-final-2026-final/docs/assets/course-materials/final-delivery-instructions.pdf)

Los archivos ZIP y TAR.GZ incluyen el código fuente de esta entrega. La distribución en tiendas y el despliegue en producción quedan fuera del alcance académico.
