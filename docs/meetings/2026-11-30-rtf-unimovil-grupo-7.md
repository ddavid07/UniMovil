# Acta de Revisión Técnica Formal (RTF) y Plan de Mejora — Grupo 7

- **Proyecto:** UniMovil
- **Grupo revisor:** Grupo 7
- **Fecha:** 30 de noviembre de 2026
- **Revisor:** Víctor Sánchez Romero
- **Secretario:** José Manuel Lara Domenech
- **Revisados:** Naoufal Kebli Jebari, Pablo Palacios Rico

---

## 1. Introducción y propósito

El presente documento recoge las conclusiones y el feedback obtenido durante la Revisión Técnica Formal (RTF). El objetivo de esta acta no es otro que servir de guía para refinar y pulir la documentación del proyecto, asegurando que los artefactos (Wiki, repositorio y metodología) reflejen fielmente el trabajo realizado y cumplan con los estándares de calidad exigidos en la asignatura.

_Nota: El feedback ha sido recibido de manera muy positiva. Las observaciones que se detallan a continuación son oportunidades de mejora para alcanzar un nivel de excelencia documental._

## 2. Observaciones sobre la Gestión de Riesgos

La estructura y el análisis de los riesgos es correcta, pero se han detectado puntos que requieren una revisión para mejorar su precisión y coherencia interna.

- **Erratas y concordancia:** Existen pequeños errores gramaticales que deben subsanarse (por ejemplo, cambiar «impacto alta» por «impacto alto»).
- **Rol del Scrum Master:** Se ha detectado que en algunos casos se le asignan responsabilidades sobre riesgos técnicos. Al Scrum Master corresponden riesgos de organización, gestión y facilitación, derivando los técnicos a los que actúan como Developers.
- **Uso ambiguo del «Responsable»:** El campo de responsable se usa indistintamente para referirse a una persona, a un equipo o a una causa. Se recomienda unificar el criterio: si es una persona, nombrarla; si es un mecanismo, cambiar el nombre del campo a «Elemento de supervisión» o similar.

## 3. Observaciones sobre las Historias de Usuario (HU)

En general, las HUs están bien redactadas, pero algunas presentan un alcance demasiado amplio o dependencias implícitas que conviene matizar para facilitar su comprobación.

- **Claridad en los criterios de HU-003 (Iniciar y cerrar sesión):** En los criterios de aceptación se habla de «credenciales válidas», pero no se especifica cuáles son. Se sugiere redactar explícitamente: «El usuario puede iniciar sesión con su correo electrónico y contraseña», para evitar ambigüedades.
- **Dependencia entre HU-002 (Crear cuenta) y HU-003 (Iniciar sesión):** Aunque es natural que dependan, se recomienda asegurar que los criterios de aceptación dejen claro que se puede probar el registro sin necesidad de tener implementado el flujo de login completo.
- **Dependencia en HU-003 (Iniciar sesión) de otras funcionalidades:** Los criterios de aceptación incluyen «una sesión iniciada permite acceder a favoritos, preferencias, incidencias propias y notificaciones.», lo que obliga a acceder a esos módulos y bloquea el cierre de esa HU si estos no existen.

## 4. Observaciones sobre los Sprints y Eventos Scrum

Los Sprints están bien estructurados, pero hay detalles de redacción y organización que conviene pulir.

- **Redundancia en el Planning:** «Sprint Goal» y «Objetivo del sprint» se están usando como sinónimos. Se recomienda unificar en un solo término (por ejemplo, «Sprint Goal») y eliminar la duplicidad.
- **Rol «Responsable funcional de la aplicación»:** Este término aparece en varios puntos y el equipo ha reconocido que no tiene una definición clara. Se recomienda eliminar esta figura o, si se mantiene, definirla explícitamente en el glosario del proyecto.
- **Sección «Archivos previstos» (Sprint 1):** Se entiende que era un boceto de organización inicial, pero no es una sección propia de un Sprint Planning. Se recomienda mover esa información a un documento de «Arquitectura inicial».
- **Desfase temporal de los Sprints:** El equipo ha justificado que los Sprints terminaron la semana del 24 de noviembre por una refactorización. Se recomienda documentar este «cambio de rumbo» en la retrospectiva para que quede constancia de que fue una decisión consciente.
- **Ausencia de Retrospective y Reflection:** Se ha identificado que falta la sección de Sprint Retrospective y Sprint Reflection en iteraciones anteriores. El equipo se ha comprometido a añadirlas en todos los Sprints completados y a incorporar esta práctica de forma sistemática en las próximas iteraciones.

## 5. Observaciones sobre Documentación Global y Metodología

Se han identificado dos secciones que están ubicadas en el lugar incorrecto y que deben ser extraídas a documentos globales.

- **Definition of Done (DoD):** Actualmente aparece incluida dentro de cada Sprint. Se recomienda extraerla a un documento único y global (por ejemplo, en la raíz del repositorio o en la Wiki principal), ya que es un acuerdo del equipo que aplica a todas las iteraciones por igual.
- **Documentación sincronizada con el código (Prompts de IA):** Se ha aclarado que esta sección era un texto de contexto para dar instrucciones a la IA. Se recomienda encarecidamente moverlo a un documento independiente (por ejemplo, `PROMPTS_IA.md`), ya que son instrucciones globales del proyecto y no deben ensuciar las actas de cada Sprint.

## 6. Plan de Acción (Próximos pasos)

Para asegurar que estas mejoras se aplican correctamente antes de la entrega final, el equipo se compromete a:

1. Corregir las erratas en la matriz de riesgos y clarificar el rol del Scrum Master.
2. Refinar las HUs mencionadas (especialmente las de autenticación) para que sus criterios de aceptación sean inequívocos.
3. Extraer la DoD y el contexto de IA a documentos globales de la Wiki.
4. Añadir las secciones de Retrospective y Reflection en los Sprints 1 a 4 (o los que correspondan).
5. Unificar la terminología de los Sprints (Sprint Goal) y eliminar la sección «Archivos previstos» del Sprint 1.
6. Revisar el backlog y los issues para asegurar que el estado de las historias coincide exactamente con lo que se muestra en GitHub.

## 7. Evidencias de la reunión: Acta firmada

A continuación se adjunta el escaneo de la hoja de apuntes tomados durante la Revisión Técnica Formal (RTF), la cual fue firmada por todos los asistentes como constancia del acuerdo y del feedback recibido.

> _Nota de transcripción: el archivo PDF de 3 páginas aportado al registrar esta acta en el repositorio no incluía la página escaneada adicional referenciada en este apartado._
