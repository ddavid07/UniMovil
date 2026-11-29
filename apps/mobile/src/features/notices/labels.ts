import type { NoticeCategory, NoticePriority } from '@unimovil/contracts';

export const noticeCategoryLabels: Record<NoticeCategory, string> = {
  closure: 'Cierre o restricción',
  accessibility: 'Accesibilidad',
  transit: 'Transporte',
  event: 'Evento',
  maintenance: 'Mantenimiento',
  general: 'Aviso general',
};

export const noticePriorityLabels: Record<NoticePriority, string> = {
  high: 'Prioridad alta',
  medium: 'Prioridad media',
  low: 'Prioridad baja',
};

export const noticesCopy = {
  title: 'Avisos y restricciones del campus',
  subtitle:
    'Consulta avisos oficiales vigentes y zonas con restricciones. Los avisos caducados dejan de mostrarse como activos.',
  allCategories: 'Todas',
  loading: 'Cargando avisos vigentes...',
  empty: 'No hay avisos ni restricciones vigentes para este filtro.',
  errorFallback: 'No se pudieron cargar los avisos vigentes. Inténtalo de nuevo.',
  retry: 'Reintentar',
  openMap: 'Ver zona en el mapa',
  backToList: 'Volver al listado',
  noExpiration: 'Sin fecha de fin definida',
  routingAffected: 'Afecta al cálculo de rutas',
  routingNotAffected: 'Aviso informativo (no modifica rutas automáticamente)',
};
