# UniMovil 0.1.0 — entrega académica

Snapshot final del repositorio para la entrega de Ingeniería del Software I (curso 2026–2027), con fecha de corte 18/12/2026. La versión reúne el código, la documentación y la evidencia enlazada de los Sprints 1–14.

## Contenido

- Cliente móvil Android/iOS y cliente público web para mapa y orientación en el Campus de Moncloa.
- API NestJS, aplicación administrativa React/Vite, contratos TypeScript compartidos y entorno local Supabase.
- Catálogo de 70 historias de usuario, Product Backlog, 14 planes/cierres de Sprint, ADR, riesgos, pruebas y memoria de entrega.
- Materiales de la asignatura, incluida la guía oficial de entrega.

## Verificación del incremento

La CI del incremento de código `dce6df8` (PR #140) registró 230 pruebas Jest/44 suites, 104 de API, 27 de administración y 14 de scripts; pasaron los checks de calidad, las exportaciones, integración local Supabase y matriz Chromium/Firefox/WebKit. CI también compiló Android y compiló/instaló/arrancó iOS en simulador. La PR #143 de cierre documental pasó los checks requeridos de calidad/plataformas/navegador y análisis estático. La [evidencia detallada](https://github.com/ddavid07/UniMovil/blob/v0.1.0/docs/iterations/sprint-14/verification.md) separa estos resultados por ejecución.

## Límites conocidos

- `HU-095.4` y la comprobación nativa del mapa de `HU-100.2` siguen abiertas: no se han ejecutado recorridos manuales de TalkBack y VoiceOver en dispositivos físicos.
- Siguen abiertas otras condiciones documentadas de datos de accesibilidad (`HU-024`), canal de soporte institucional (`HU-096.3/.4`), cobertura transversal de auditoría para dominios futuros (`HU-097`) e instalación física sobre versión anterior (`HU-098.4`).
- No hay Supabase gestionado, SMTP institucional, proceso operativo de moderación ni proveedor de teselas seleccionado para producción. No se incluyen credenciales ni se autoriza el uso con datos reales.
- Esta es una entrega académica de código fuente, no un binario de tienda ni un despliegue de producción.

## Documentación y adjuntos

- [Memoria de entrega final](https://github.com/ddavid07/UniMovil/blob/v0.1.0/docs/delivery/final-report.md)
- [Notas de versión del artefacto](https://github.com/ddavid07/UniMovil/blob/v0.1.0/docs/development/release-notes.md)
- [Informe RTF realizado al Grupo 2](https://github.com/ddavid07/UniMovil/blob/v0.1.0/docs/delivery/attachments/rtf-grupo2.pdf)
- [Instrucciones oficiales de entrega](https://github.com/ddavid07/UniMovil/blob/v0.1.0/docs/assets/course-materials/final-delivery-instructions.pdf)

GitHub proporciona los archivos ZIP y TAR del código fuente asociados a este tag. Esta release no altera ni reescribe el historial previo del repositorio.
