import type { SupportedLanguage } from '@unimovil/contracts';
import appConfig from '../../../app.json';

export type ReleaseStage = 'development_candidate' | 'published';

export interface ApprovedSupportChannel {
  label: string;
  responsibleTeam: string;
  contactUri: string;
  allowsTechnicalReport: boolean;
}

export interface ArtifactReleaseMetadata {
  appName: string;
  version: string;
  scheme: string;
  releaseStage: ReleaseStage;
  supportChannel: ApprovedSupportChannel | null;
}

export interface FaqEntry {
  id:
    | 'map-and-offline'
    | 'routes-and-transit'
    | 'accessibility-certainty'
    | 'incidents-and-privacy'
    | 'permissions-and-notifications';
  question: string;
  answer: string;
  keyLimit: string;
}

export interface ReleaseNoteEntry {
  version: string;
  date: string;
  stage: ReleaseStage;
  summary: string;
  highlights: readonly string[];
  knownLimits: readonly string[];
  dataPreservationNote: string;
}

interface RawExpoConfig {
  expo?: {
    name?: unknown;
    version?: unknown;
    scheme?: unknown;
    extra?: {
      releaseStage?: unknown;
      supportChannel?: unknown;
    };
  };
}

const UNAPPROVED_DESTINATION_PATTERN =
  /github\.com|githubusercontent\.com|@(?:gmail|hotmail|outlook|yahoo|icloud)\./i;

const ALLOWED_CONTACT_URI_PATTERN =
  /^(?:mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/\S+)$/i;

export function resolveApprovedSupportChannel(
  raw: unknown,
): ApprovedSupportChannel | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const candidate = raw as Record<string, unknown>;
  const label = typeof candidate.label === 'string' ? candidate.label.trim() : '';
  const responsibleTeam =
    typeof candidate.responsibleTeam === 'string'
      ? candidate.responsibleTeam.trim()
      : '';
  const contactUri =
    typeof candidate.contactUri === 'string' ? candidate.contactUri.trim() : '';
  const approved = candidate.approved === true;

  if (!approved || !label || !responsibleTeam || !contactUri) {
    return null;
  }
  if (!ALLOWED_CONTACT_URI_PATTERN.test(contactUri)) {
    return null;
  }
  if (UNAPPROVED_DESTINATION_PATTERN.test(contactUri)) {
    return null;
  }

  return {
    label,
    responsibleTeam,
    contactUri,
    allowsTechnicalReport: candidate.allowsTechnicalReport !== false,
  };
}

export function getArtifactReleaseMetadata(
  rawConfig: RawExpoConfig = appConfig as RawExpoConfig,
): ArtifactReleaseMetadata {
  const expo = rawConfig?.expo ?? {};
  const appName =
    typeof expo.name === 'string' && expo.name.trim().length > 0
      ? expo.name.trim()
      : 'UniMovil';
  const version =
    typeof expo.version === 'string' && expo.version.trim().length > 0
      ? expo.version.trim()
      : '0.0.0';
  const scheme =
    typeof expo.scheme === 'string' && expo.scheme.trim().length > 0
      ? expo.scheme.trim()
      : 'unimovil';
  const releaseStage: ReleaseStage =
    expo.extra?.releaseStage === 'published' ? 'published' : 'development_candidate';
  const supportChannel = resolveApprovedSupportChannel(expo.extra?.supportChannel);

  return {
    appName,
    version,
    scheme,
    releaseStage,
    supportChannel,
  };
}

const CREDENTIAL_PATTERNS: readonly RegExp[] = [
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  /\b(?:sk|sb|sbp|ghp|gho|ghs)_[A-Za-z0-9_-]{10,}\b/g,
  /(?:password|passwd|contrase(?:ñ|n)a|token|secret|cookie|api[_-]?key)\s*[:=]\s*\S+/gi,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
];

export function sanitizeTechnicalReportText(raw: string): string {
  let sanitized = raw;
  for (const pattern of CREDENTIAL_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized.trim();
}

export function buildTechnicalDiagnosticSummary(options: {
  platform: string;
  metadata?: ArtifactReleaseMetadata;
  note?: string;
}): string {
  const metadata = options.metadata ?? getArtifactReleaseMetadata();
  const base = `${metadata.appName} ${metadata.version} (${metadata.releaseStage}) · ${options.platform}`;
  if (!options.note || options.note.trim().length === 0) {
    return base;
  }
  return `${base} — ${sanitizeTechnicalReportText(options.note)}`;
}

const FAQ_CATALOG: Record<SupportedLanguage, readonly FaqEntry[]> = {
  es: [
    {
      id: 'map-and-offline',
      question: '¿Cómo consulto el mapa, la búsqueda y qué funciona sin conexión?',
      answer:
        'Puedes abrir el mapa del Campus de Moncloa, buscar edificios o servicios por nombre o categoría, aplicar filtros y alternar a la vista «Lista» sin crear cuenta ni conceder permisos. Cuando falla la red o el servidor, el respaldo local (Modo A) conserva el catálogo base, el grafo peatonal y el horario GTFS empaquetado con su fecha de comprobación.',
      keyLimit:
        'El mapa base no funciona offline: no se descargan ni precargan teselas de OpenStreetMap.',
    },
    {
      id: 'routes-and-transit',
      question: '¿Cómo se calculan las rutas a pie y los horarios de autobús EMT?',
      answer:
        'Las rutas peatonales se calculan localmente sobre caminos cartografiados en OpenStreetMap indicando distancia, tiempo estimado y pasos. El panel de transporte muestra líneas, paradas y salidas programadas a partir del conjunto GTFS oficial de EMT Madrid o registros manuales identificados con su origen y estado de vigencia.',
      keyLimit:
        'Las llegadas de autobús no son en tiempo real, la alternativa de autobús evalúa una única línea directa sin transbordos y no existe red ciclista verificada.',
    },
    {
      id: 'accessibility-certainty',
      question: '¿Qué significan los recursos y preferencias de accesibilidad?',
      answer:
        'Cada recurso de movilidad muestra su fuente, fecha de comprobación y estado de certeza (confirmado, afectado, no disponible o desconocido). En el planificador puedes activar durante la sesión la opción para evitar tramos cartografiados como escaleras y revisar advertencias de restricciones publicadas.',
      keyLimit:
        'No se certifican rutas accesibles sin datos confirmados en todos sus tramos y accesos; evitar escaleras conocidas no garantiza accesibilidad para silla de ruedas.',
    },
    {
      id: 'incidents-and-privacy',
      question:
        '¿Cómo se envían las incidencias del campus y cómo se protege mi privacidad?',
      answer:
        'Con sesión iniciada puedes comunicar incidencias eligiendo manualmente la ubicación en el campus (sin usar GPS automático) y adjuntando hasta tres fotografías. Las imágenes se procesan para retirar metadatos EXIF y se guardan en almacenamiento privado. Solo las incidencias revisadas y publicadas muestran un resumen público con ubicación aproximada, sin identificar a quien informó.',
      keyLimit:
        'Las incidencias del campus sirven para reportar barreras o afecciones de movilidad, no sustituyen un servicio de emergencias ni de soporte técnico.',
    },
    {
      id: 'permissions-and-notifications',
      question: '¿Qué permisos opcionales existen y cómo funcionan los avisos?',
      answer:
        'La ubicación en primer plano solo se consulta de forma puntual cuando lo solicitas y permanece en memoria durante la sesión. El permiso de notificaciones es independiente y permite presentar avisos locales cuando sincronizas tu buzón con la aplicación abierta; si lo deniegas o tu navegador no lo soporta, todos los eventos siguen disponibles en el buzón privado de tu cuenta.',
      keyLimit:
        'Las notificaciones no se entregan remotamente ni en segundo plano (no hay servicio push externo).',
    },
  ],
  en: [
    {
      id: 'map-and-offline',
      question: 'How do map browsing, search and offline fallback work?',
      answer:
        'You can browse the Moncloa Campus map, search buildings or services by name or category, filter categories and switch to the textual "List" view without an account or device permissions. When the network or server is unavailable, local fallback (Mode A) keeps the bundled place catalog, walking graph and static GTFS schedules with their verification dates.',
      keyLimit:
        'The basemap does not work offline: OpenStreetMap tiles are neither preloaded nor downloaded.',
    },
    {
      id: 'routes-and-transit',
      question: 'How are walking routes and EMT bus schedules calculated?',
      answer:
        'Walking routes are computed locally over mapped OpenStreetMap paths with estimated distance, duration and step-by-step directions. The transit panel displays lines, stops and scheduled departures from the official EMT Madrid GTFS snapshot or manual entries labeled with their source and validity state.',
      keyLimit:
        'Bus arrivals are not real-time, the bus option evaluates a single direct line without transfers, and there is no verified cycling route network.',
    },
    {
      id: 'accessibility-certainty',
      question: 'What do accessibility resources and route preferences mean?',
      answer:
        'Each mobility resource displays its source, verification date and certainty state (confirmed, affected, unavailable or unknown). In the route planner you can enable a session preference to avoid mapped stairs and inspect active restriction warnings.',
      keyLimit:
        'Accessible routes are never certified without confirmed data across all segments and entrances; avoiding mapped stairs does not guarantee wheelchair accessibility.',
    },
    {
      id: 'incidents-and-privacy',
      question: 'How are campus incidents submitted and how is my privacy protected?',
      answer:
        'When signed in, you can report mobility incidents by selecting a campus location manually (without automatic GPS tracking) and attaching up to three photos. Images are stripped of EXIF metadata and stored privately. Only reviewed and published incidents appear publicly with approximate coordinates and without identifying the reporter.',
      keyLimit:
        'Campus incidents report mobility obstacles or disruptions and are not an emergency channel or a technical support desk.',
    },
    {
      id: 'permissions-and-notifications',
      question: 'Which device permissions are optional and how do alerts work?',
      answer:
        'Foreground location is checked only on explicit request and kept in memory during the active session. Notification permission is separate and allows local foreground presentation when your account inbox syncs while the app is open; if denied or unsupported, every alert remains available in your private account inbox.',
      keyLimit:
        'Notifications are neither delivered remotely nor in the background (there is no external push service).',
    },
  ],
};

export function getFaqEntries(language: SupportedLanguage): readonly FaqEntry[] {
  return FAQ_CATALOG[language] ?? FAQ_CATALOG.es;
}

function buildReleaseNotesForLanguage(
  language: SupportedLanguage,
  metadata: ArtifactReleaseMetadata,
): readonly ReleaseNoteEntry[] {
  if (language === 'en') {
    return [
      {
        version: metadata.version,
        date: '2026-12-13',
        stage: metadata.releaseStage,
        summary:
          'Integrated candidate build for browser, Android and iOS covering campus orientation, static transit, account personalization, private incidents and resilience/accessibility hardening.',
        highlights: [
          'Interactive Moncloa Campus map (MapLibre on mobile, Leaflet on web), local search, category filters, on-demand foreground location and operable textual list alternative.',
          'Local pedestrian routing over OSM paths, EMT Madrid static GTFS schedules and manual transit records with explicit provenance and validity warnings.',
          'Mobility and accessibility resources with explicit certainty states (confirmed, affected, unavailable, unknown) and session-level stair avoidance.',
          'Optional account with owner-isolated favorites, mobility and display preferences (Spanish/English, metric/imperial, 24h/12h), saved routes, opt-out recent history, public v=1 share links and private in-app alert inbox.',
          'Private campus incident reporting with EXIF stripping, idempotent retry and draft preservation, official campus notices, normalized error/empty/offline states and WCAG 2.2 AA contrast/keyboard/320 px reflow improvements.',
        ],
        knownLimits: [
          'Development candidate build (not a published store release); production hosting, institutional moderation and an operational support channel are not configured.',
          'No offline basemap tile caching, no real-time EMT arrivals, no multi-line bus transfers, no verified cycling routing, no certified wheelchair routing without confirmed field attributes and no remote background push notifications.',
        ],
        dataPreservationNote:
          'Updating the application preserves your account profile, favorites, synced and local preferences, saved routes, recent history and submitted incidents across schema and client updates.',
      },
    ];
  }

  return [
    {
      version: metadata.version,
      date: '2026-12-13',
      stage: metadata.releaseStage,
      summary:
        'Compilación candidata integrada para navegador, Android e iOS con orientación en el campus, transporte estático, personalización privada, incidencias y refuerzo de resiliencia y accesibilidad.',
      highlights: [
        'Mapa interactivo del Campus de Moncloa (MapLibre en móvil y Leaflet en web), búsqueda local, filtros por categoría, ubicación puntual en primer plano y lista textual alternativa operable.',
        'Cálculo local de rutas a pie sobre red OSM, horarios estáticos GTFS de EMT Madrid y registros manuales con indicación explícita de origen y vigencia.',
        'Recursos de movilidad y accesibilidad con estados de certeza explícitos (confirmado, afectado, no disponible o desconocido) y preferencia de sesión para evitar escaleras cartografiadas.',
        'Cuenta opcional con aislamiento por propietario para favoritos, preferencias de movilidad e idioma/unidades (español/inglés, métrico/imperial, 24 h/12 h), rutas habituales, historial con opción de desactivación, enlaces públicos versionados v=1 y buzón privado de avisos.',
        'Comunicación privada de incidencias con limpieza EXIF, conservación de borradores y reintento idempotente, consulta de avisos oficiales, estados diferenciados de error/vacío/falta de red y mejoras de contraste AA, teclado y redistribución a 320 px.',
      ],
      knownLimits: [
        'Compilación candidata de desarrollo (no publicada en tiendas); el alojamiento en producción, la moderación institucional y el canal operativo de soporte no están configurados.',
        'Sin mapa base offline ni descarga de teselas, sin llegadas EMT en tiempo real, sin combinación de varias líneas de autobús, sin red ciclista verificada, sin certificación de rutas en silla de ruedas sin datos confirmados y sin notificaciones push remotas en segundo plano.',
      ],
      dataPreservationNote:
        'Las actualizaciones de la aplicación conservan el perfil, los favoritos, las preferencias locales y sincronizadas, las rutas guardadas, el historial y las incidencias asociadas a tu cuenta.',
    },
  ];
}

export function getBundledReleaseNotes(
  language: SupportedLanguage,
  metadata: ArtifactReleaseMetadata = getArtifactReleaseMetadata(),
): readonly ReleaseNoteEntry[] {
  return buildReleaseNotesForLanguage(language, metadata);
}
