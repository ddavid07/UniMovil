import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  placeCategoryName,
  MIN_QUERY_LENGTH,
  normalizeSearchText,
  type Place,
} from '../domain/places';
import { colors } from '../../../shared/theme';

interface PlaceResultsProps {
  places: readonly Place[];
  query: string;
  selectedId: string | null;
  hasCategoryFilters?: boolean;
  onSelect: (place: Place) => void;
  onClear: () => void;
  onResetFilters?: () => void;
}

export function PlaceResults({
  places,
  query,
  selectedId,
  hasCategoryFilters = false,
  onSelect,
  onClear,
  onResetFilters,
}: PlaceResultsProps) {
  const isSearching = query.trim().length > 0;
  const hasSearchTerm =
    Array.from(normalizeSearchText(query)).length >= MIN_QUERY_LENGTH;

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text accessibilityRole="header" style={styles.heading}>
            {isSearching ? 'Resultados' : 'Lugares del campus'}
          </Text>
          <Text style={styles.description}>
            {isSearching && !hasSearchTerm
              ? 'Escribe al menos dos caracteres para buscar.'
              : isSearching
                ? `${places.length} ${places.length === 1 ? 'coincidencia' : 'coincidencias'}`
                : 'Consulta los lugares también en esta lista.'}
          </Text>
        </View>
        <Text style={styles.count}>{places.length}</Text>
      </View>

      {places.length === 0 && isSearching && !hasSearchTerm ? (
        <View style={styles.emptyState}>
          <Text style={styles.description}>
            Añade otro carácter para mostrar sugerencias.
          </Text>
        </View>
      ) : places.length === 0 && hasCategoryFilters ? (
        <View style={styles.emptyState}>
          <Text accessibilityRole="alert" style={styles.emptyTitle}>
            {isSearching
              ? 'No hay coincidencias en las categorías activas.'
              : 'No hay lugares en las categorías activas.'}
          </Text>
          <Text style={styles.description}>
            Activa otra categoría o restablece los filtros.
          </Text>
          {onResetFilters && (
            <Pressable
              accessibilityRole="button"
              onPress={onResetFilters}
              style={({ pressed }) => [styles.clearAction, pressed && styles.pressed]}
            >
              <Text style={styles.clearActionText}>Restablecer categorías</Text>
            </Pressable>
          )}
          {isSearching && (
            <Pressable
              accessibilityRole="button"
              onPress={onClear}
              style={({ pressed }) => [styles.clearAction, pressed && styles.pressed]}
            >
              <Text style={styles.clearActionText}>Borrar búsqueda</Text>
            </Pressable>
          )}
        </View>
      ) : places.length === 0 ? (
        <View style={styles.emptyState}>
          {isSearching ? (
            <>
              <Text accessibilityRole="alert" style={styles.emptyTitle}>
                No hay coincidencias para “{query}”.
              </Text>
              <Text style={styles.description}>
                Cambia la búsqueda para encontrar otro lugar.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onClear}
                style={({ pressed }) => [styles.clearAction, pressed && styles.pressed]}
              >
                <Text style={styles.clearActionText}>Borrar búsqueda</Text>
              </Pressable>
            </>
          ) : (
            <Text accessibilityRole="alert" style={styles.emptyTitle}>
              No hay lugares disponibles.
            </Text>
          )}
        </View>
      ) : (
        <View style={styles.list}>
          {places.map((place) => {
            const selected = selectedId === place.id;

            return (
              <Pressable
                accessibilityLabel={`${place.name}, ${placeCategoryName(place)}, ${selected ? 'seleccionado' : 'mostrar en el mapa'}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                key={place.id}
                onPress={() => onSelect(place)}
                style={({ pressed }) => [
                  styles.row,
                  selected && styles.selectedRow,
                  pressed && styles.pressed,
                ]}
                testID={`place-result-${place.id}`}
              >
                <View style={[styles.marker, selected && styles.selectedMarker]}>
                  <Text
                    style={[styles.markerText, selected && styles.selectedMarkerText]}
                  >
                    {place.name.charAt(0).toLocaleUpperCase('es')}
                  </Text>
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.placeName}>{place.name}</Text>
                  <Text style={styles.category}>{placeCategoryName(place)}</Text>
                </View>
                <Text accessibilityElementsHidden style={styles.arrow}>
                  ›
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headingCopy: {
    gap: 3,
  },
  heading: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
  },
  description: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  count: {
    minWidth: 34,
    minHeight: 34,
    paddingHorizontal: 6,
    borderRadius: 17,
    color: colors.googleBlueDark,
    backgroundColor: colors.googleBlueSoft,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 34,
  },
  list: {
    gap: 8,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  selectedRow: {
    borderColor: colors.googleBlue,
    backgroundColor: colors.googleBlueSoft,
  },
  pressed: {
    opacity: 0.78,
  },
  marker: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
  },
  selectedMarker: {
    backgroundColor: colors.googleBlue,
  },
  selectedMarkerText: { color: colors.surface },
  markerText: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  rowCopy: {
    flex: 1,
    gap: 3,
  },
  placeName: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  category: {
    color: colors.muted,
    fontSize: 12,
  },
  arrow: {
    marginLeft: 4,
    color: colors.googleBlue,
    fontSize: 22,
  },
  emptyState: {
    alignItems: 'flex-start',
    gap: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  emptyTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  clearAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.googleBlueSoft,
  },
  clearActionText: {
    color: colors.googleBlueDark,
    fontSize: 13,
    fontWeight: '700',
  },
});
