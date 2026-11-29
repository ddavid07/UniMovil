import http from 'node:http';

const notices = [
  {
    publicId: 'notice-obras-norte',
    title: 'Obras en acceso norte de Facultad de Informática',
    summary: 'Paso peatonal cerrado temporalmente por mejoras de pavimentación.',
    body: 'Se están realizando labores de pavimentación y mejora de accesibilidad en la entrada norte de la Facultad de Informática. Utiliza el acceso sur durante el periodo indicado.',
    category: 'closure',
    priority: 'high',
    affectedZone: 'Facultad de Informática',
    placeId: 'osm-way-15431473',
    startsAt: new Date(Date.now() - 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 86400000 * 5).toISOString(),
    updatedAt: new Date().toISOString(),
    sourceName: 'Gerencia y Obras UCM',
    isRestriction: true,
    affectsRouting: true,
    routeImpactNote:
      'Paso cortado en acceso norte: desvío señalizado hacia la puerta sur.',
  },
  {
    publicId: 'notice-paraninfo-cultura',
    title: 'Jornada cultural y feria universitaria en Paraninfo',
    summary: 'Actividades al aire libre y feria informativa en la explanada.',
    body: 'Durante el día de hoy se celebra la jornada de bienvenida y feria de asociaciones universitarias en el Paraninfo. Tránsito peatonal denso en la zona central.',
    category: 'event',
    priority: 'medium',
    affectedZone: 'Paraninfo / Campus Central',
    startsAt: new Date(Date.now() - 7200000).toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    updatedAt: new Date().toISOString(),
    sourceName: 'Vicerrectorado de Cultura UCM',
    isRestriction: false,
    affectsRouting: false,
  },
  {
    publicId: 'notice-mantenimiento-ascensor',
    title: 'Mantenimiento preventivo en ascensor del Edificio de Alumnos',
    summary: 'Ascensor principal fuera de servicio temporalmente.',
    body: 'Revisión técnica periódica del ascensor principal. Se recomienda utilizar el elevador alternativo del ala este para acceso con movilidad reducida.',
    category: 'accessibility',
    priority: 'high',
    affectedZone: 'Edificio de Estudiantes / Alumnos',
    startsAt: new Date(Date.now() - 1800000).toISOString(),
    expiresAt: new Date(Date.now() + 14400000).toISOString(),
    updatedAt: new Date().toISOString(),
    sourceName: 'Unidad de Mantenimiento y Accesibilidad',
    isRestriction: true,
    affectsRouting: false,
  },
  {
    publicId: 'notice-bus-desvio',
    title: 'Aviso de refuerzo en paradas de línea G y 82',
    summary: 'Frecuencia aumentada durante las horas punta.',
    body: 'EMT Madrid y el Consorcio de Transportes refuerzan las expediciones de las líneas G y 82 en sentido Ciudad Universitaria.',
    category: 'transit',
    priority: 'low',
    affectedZone: 'Paradas Ciudad Universitaria y Paraninfo',
    startsAt: new Date(Date.now() - 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 86400000 * 2).toISOString(),
    updatedAt: new Date().toISOString(),
    sourceName: 'Consorcio Regional de Transportes',
    isRestriction: false,
    affectsRouting: false,
  },
];

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, 'http://localhost:3001');
  if (url.pathname === '/api/notices' || url.pathname === '/notices') {
    const category = url.searchParams.get('category');
    const filtered = category
      ? notices.filter((n) => n.category === category)
      : notices;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ items: filtered, fetchedAt: new Date().toISOString() }));
    return;
  }

  if (
    url.pathname.startsWith('/api/notices/') ||
    url.pathname.startsWith('/notices/')
  ) {
    const publicId = url.pathname.split('/').pop();
    const notice = notices.find((n) => n.publicId === publicId);
    if (notice) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(notice));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Aviso no encontrado' }));
    return;
  }

  if (url.pathname === '/api/incidents' || url.pathname === '/incidents') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ incidents: [] }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Not found' }));
});

server.listen(3001, () => {
  console.log('Dev mock API running on http://localhost:3001');
});
