import { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors } from '../../../shared/theme';
import { formatClockTime } from '../../../shared/i18n';
import { usePreferences } from '../../../shared/preferences/PreferencesContext';
import {
  effectiveTransitValidityState,
  formatTransitServicePeriod,
  formatTransitTimestampDate,
  getLineStops,
  linesServingStop,
  transitRecordProvenanceLabel,
  upcomingDeparturesForStop,
  type TransitDataset,
  type TransitLine,
  type TransitStop,
} from '../domain/transit';

const EMT_PUBLIC_WEBSITE = 'https://www.emtmadrid.es/EMTBUS/Incidencias.aspx';

interface TransitPanelProps {
  dataset: TransitDataset;
  selectedLineId: string | null;
  selectedStopId: string | null;
  onSelectLine: (line: TransitLine) => void;
  onSelectStop: (stop: TransitStop) => void;
  onRouteToStop: (stop: TransitStop) => void;
  now?: Date;
}

export function TransitPanel({
  dataset,
  selectedLineId,
  selectedStopId,
  onSelectLine,
  onSelectStop,
  onRouteToStop,
  now: suppliedNow,
}: TransitPanelProps) {
  const { preferences } = usePreferences();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const [clock, setClock] = useState(() => suppliedNow ?? new Date());
  const lines = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es');
    return dataset.lines.filter((line) =>
      `${line.reference} ${line.name} ${line.patterns.map((pattern) => pattern.headsign).join(' ')}`
        .toLocaleLowerCase('es')
        .includes(normalized),
    );
  }, [dataset.lines, query]);
  const selectedLine = dataset.lines.find((line) => line.id === selectedLineId);
  const selectedPattern =
    selectedLine?.patterns.find((pattern) => pattern.id === selectedPatternId) ??
    selectedLine?.patterns[0];
  const selectedStop = dataset.stops.find((stop) => stop.id === selectedStopId);
  const orderedStops =
    selectedLine && selectedPattern
      ? getLineStops(selectedLine, dataset.stops, selectedPattern.id)
      : [];
  const stopLines = selectedStop ? linesServingStop(selectedStop, dataset.lines) : [];
  const departures = selectedStop
    ? upcomingDeparturesForStop(selectedStop.id, clock, dataset, 3, selectedLineId)
    : [];
  const validityState = effectiveTransitValidityState(dataset, clock);
  const servicePeriodLabel = formatTransitServicePeriod(dataset.source);
  const importDateLabel =
    'lastImportedAt' in dataset.source
      ? formatTransitTimestampDate(dataset.source.lastImportedAt)
      : 'Instantánea base local';

  useEffect(() => {
    if (suppliedNow || !expanded) {
      if (suppliedNow) setClock(suppliedNow);
      return undefined;
    }
    const interval = setInterval(() => setClock(new Date()), 60_000);
    return () => clearInterval(interval);
  }, [expanded, suppliedNow]);

  useEffect(() => {
    setSelectedPatternId(null);
  }, [selectedLineId]);

  async function openExternal(url: string): Promise<void> {
    try {
      await Linking.openURL(url);
    } catch {
      // Keep the panel usable if the device cannot open the external link.
    }
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={styles.heading}
      >
        <View style={styles.headingCopy}>
          <Text style={styles.title}>Autobuses y paradas</Text>
          <Text style={styles.subtitle}>
            Horarios programados y recorridos del campus
          </Text>
        </View>
        <Text style={styles.expandIcon}>{expanded ? '−' : '+'}</Text>
      </Pressable>
      {expanded && (
        <View style={styles.content}>
          {validityState === 'outdated' && (
            <View accessibilityRole="alert" style={styles.validityAlert}>
              <Text style={styles.validityAlertTitle}>
                Horario GTFS desactualizado · periodo de servicio vencido (
                {servicePeriodLabel}).
              </Text>
              <Text style={styles.validityAlertBody}>
                Se conserva el último conjunto válido publicado, pero su calendario no
                equivale a una comprobación vigente.
              </Text>
            </View>
          )}
          {validityState === 'unknown' && (
            <View accessibilityRole="alert" style={styles.validityNotice}>
              <Text style={styles.validityNoticeTitle}>
                Vigencia del horario GTFS no declarada.
              </Text>
              <Text style={styles.validityNoticeBody}>
                El conjunto actual no declara un intervalo de servicio evaluable; no se
                presenta como horario vigente.
              </Text>
            </View>
          )}
          <TextInput
            accessibilityLabel="Buscar línea de autobús"
            autoCorrect={false}
            spellCheck={false}
            onChangeText={setQuery}
            placeholder="Busca por línea o destino"
            style={styles.input}
            value={query}
          />
          {dataset.lines.length === 0 ? (
            <Text style={styles.notice}>
              No hay líneas de autobús activas en el conjunto publicado.
            </Text>
          ) : lines.length === 0 ? (
            <Text style={styles.notice}>
              Ninguna línea activa coincide con la búsqueda.
            </Text>
          ) : (
            <ScrollView
              horizontal
              contentContainerStyle={styles.lines}
              showsHorizontalScrollIndicator={false}
            >
              {lines.map((line) => {
                const direction = line.patterns[0]?.headsign || line.name;
                return (
                  <Pressable
                    accessibilityLabel={`${line.reference}: ${direction}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: line.id === selectedLineId }}
                    key={line.id}
                    onPress={() => {
                      setSelectedPatternId(line.patterns[0]?.id ?? null);
                      onSelectLine(line);
                    }}
                    style={[
                      styles.lineButton,
                      line.id === selectedLineId && styles.lineButtonSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.lineRef,
                        line.id === selectedLineId && styles.lineRefSelected,
                      ]}
                    >
                      {line.reference}
                    </Text>
                    <Text numberOfLines={1} style={styles.lineDirection}>
                      {direction}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          {dataset.lines.length > 0 && !selectedLine ? (
            <Text style={styles.notice}>
              Selecciona una línea para consultar su recorrido, paradas y horarios.
            </Text>
          ) : selectedLine ? (
            <View style={styles.detail}>
              <Text accessibilityRole="header" style={styles.detailTitle}>
                Línea {selectedLine.reference}: {selectedLine.name}
              </Text>
              <Text style={styles.provenanceCopy}>
                Origen: {transitRecordProvenanceLabel(selectedLine, dataset)}.
              </Text>
              {selectedLine.patterns.length > 1 && (
                <View
                  accessibilityLabel="Sentido del recorrido"
                  style={styles.directions}
                >
                  {selectedLine.patterns.map((pattern) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: pattern.id === selectedPattern?.id,
                      }}
                      key={pattern.id}
                      onPress={() => setSelectedPatternId(pattern.id)}
                      style={[
                        styles.directionButton,
                        pattern.id === selectedPattern?.id &&
                          styles.directionButtonSelected,
                      ]}
                    >
                      <Text style={styles.directionText}>
                        {pattern.headsign || `Sentido ${pattern.directionId}`}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <Text style={styles.detailCopy}>
                Recorrido y secuencia de paradas en el sentido{' '}
                {selectedPattern?.headsign || selectedPattern?.directionId}.
              </Text>
              <ScrollView style={styles.stops}>
                {orderedStops.map((stop, index) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: stop.id === selectedStopId }}
                    key={`${index}-${stop.id}`}
                    onPress={() => onSelectStop(stop)}
                    style={[
                      styles.stop,
                      stop.id === selectedStopId && styles.stopSelected,
                    ]}
                  >
                    <Text style={styles.stopNumber}>{index + 1}</Text>
                    <Text style={styles.stopName}>{stop.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Text style={styles.notice}>
                {selectedLine.sourceKind === 'manual'
                  ? `Horarios estáticos registrados manualmente (${selectedLine.manualQualityStatus === 'provisional' ? 'dato provisional pendiente de confirmación' : 'dato confirmado'}). No son tiempos de llegada en tiempo real.`
                  : `Horarios estáticos de ${dataset.source.name}, actualización del conjunto: ${formatTransitTimestampDate(dataset.source.updatedAt)}. No son tiempos de llegada en tiempo real.`}
              </Text>
              {(selectedLine.url || dataset.source.datasetUrl) && (
                <Pressable
                  accessibilityRole="link"
                  onPress={() =>
                    void openExternal(selectedLine.url || dataset.source.datasetUrl)
                  }
                >
                  <Text style={styles.link}>
                    Consultar fuente y condiciones del conjunto
                  </Text>
                </Pressable>
              )}
            </View>
          ) : null}
          {selectedStop && (
            <View style={styles.stopDetail}>
              <Text accessibilityRole="header" style={styles.detailTitle}>
                {selectedStop.name}
              </Text>
              <Text style={styles.provenanceCopy}>
                Origen de la parada:{' '}
                {transitRecordProvenanceLabel(selectedStop, dataset)}.
              </Text>
              <Text style={styles.detailCopy}>
                Líneas con parada en este punto:{' '}
                {stopLines.map((line) => line.reference).join(', ') || 'ninguna'}.
              </Text>
              {departures.length > 0 ? (
                <View
                  accessibilityLabel="Próximas salidas programadas"
                  style={styles.departures}
                >
                  <Text style={styles.departureHeading}>
                    Próximas salidas programadas
                  </Text>
                  {departures.map((departure) => (
                    <Text
                      key={`${departure.lineId}-${departure.scheduledTime}-${departure.headsign}`}
                      style={styles.departure}
                    >
                      {departure.lineReference} ·{' '}
                      {formatClockTime(departure.scheduledTime, preferences.timeFormat)}{' '}
                      ·{' '}
                      {departure.minutesUntil === 0
                        ? 'ahora, según horario'
                        : `en ${departure.minutesUntil} min`}{' '}
                      · {departure.headsign}
                    </Text>
                  ))}
                </View>
              ) : (
                <Text style={styles.notice}>
                  El horario estático no contiene salidas próximas para esta selección.
                  Comprueba el servicio con EMT Madrid.
                </Text>
              )}
              <Text style={styles.notice}>
                La aplicación no consulta incidencias en tiempo real. Verifica avisos
                antes de viajar.
              </Text>
              <Pressable
                accessibilityRole="link"
                onPress={() => void openExternal(EMT_PUBLIC_WEBSITE)}
              >
                <Text style={styles.link}>Consultar avisos de EMT Madrid</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => onRouteToStop(selectedStop)}
                style={styles.routeButton}
              >
                <Text style={styles.routeButtonText}>Crear ruta a esta parada</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.sourceMetadataBox}>
            <Text style={styles.sourceMetadataLine}>
              Periodo de servicio declarado: {servicePeriodLabel} · Estado:{' '}
              {validityState === 'valid'
                ? 'Vigente'
                : validityState === 'outdated'
                  ? 'Desactualizado'
                  : 'No declarado'}
            </Text>
            <Text style={styles.sourceMetadataLine}>
              Actualización del proveedor:{' '}
              {formatTransitTimestampDate(dataset.source.updatedAt)} · Importación:{' '}
              {importDateLabel} · Última comprobación:{' '}
              {formatTransitTimestampDate(dataset.source.checkedAt)}
            </Text>
          </View>
          <Text style={styles.attribution}>
            Datos: {dataset.source.name} · licencia {dataset.source.license} · conjunto
            comprobado el {formatTransitTimestampDate(dataset.source.checkedAt)}
            {dataset.source.campusBoundaryLicense
              ? `. Geometría y recorte del campus: ${dataset.source.campusBoundaryLicense}.`
              : '.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    elevation: 1,
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  heading: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  headingCopy: { flex: 1, gap: 2 },
  title: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 11 },
  expandIcon: { color: colors.googleBlue, fontSize: 22, fontWeight: '600' },
  content: { gap: 9, paddingHorizontal: 14, paddingBottom: 14 },
  input: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: colors.ink,
    backgroundColor: colors.surfaceAlt,
  },
  lines: { gap: 7, paddingVertical: 2 },
  lineButton: {
    width: 175,
    minHeight: 54,
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  lineButtonSelected: {
    borderColor: colors.googleBlue,
    backgroundColor: colors.googleBlueSoft,
  },
  lineRef: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  lineRefSelected: { color: colors.googleBlueDark },
  lineDirection: { color: colors.muted, fontSize: 10 },
  detail: { gap: 6 },
  detailTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  provenanceCopy: { color: colors.googleBlueDark, fontSize: 11, fontWeight: '600' },
  detailCopy: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  validityAlert: {
    gap: 3,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FEF3C7',
  },
  validityAlertTitle: { color: '#92400E', fontSize: 11, fontWeight: '700' },
  validityAlertBody: { color: '#92400E', fontSize: 10, lineHeight: 14 },
  validityNotice: {
    gap: 3,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  validityNoticeTitle: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  validityNoticeBody: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  sourceMetadataBox: {
    gap: 3,
    padding: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
  },
  sourceMetadataLine: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  directions: { gap: 6 },
  directionButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  directionButtonSelected: {
    borderColor: colors.googleBlue,
    backgroundColor: colors.googleBlueSoft,
  },
  directionText: { color: colors.ink, fontSize: 11 },
  stops: { maxHeight: 170, borderRadius: 12, backgroundColor: colors.surfaceAlt },
  stop: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderColor: colors.hairline,
  },
  stopSelected: { backgroundColor: colors.googleBlueSoft },
  stopNumber: {
    width: 20,
    color: colors.googleBlueDark,
    fontSize: 11,
    fontWeight: '700',
  },
  stopName: { flex: 1, color: colors.ink, fontSize: 11 },
  stopDetail: {
    gap: 6,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  departures: { gap: 4, paddingVertical: 4 },
  departureHeading: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  departure: { color: colors.ink, fontSize: 11, lineHeight: 16 },
  routeButton: {
    minHeight: 36,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.googleBlueSoft,
  },
  routeButtonText: { color: colors.googleBlueDark, fontSize: 11, fontWeight: '700' },
  notice: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  link: {
    color: colors.googleBlueDark,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  attribution: { color: colors.muted, fontSize: 9, lineHeight: 13 },
});
