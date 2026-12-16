import { CollapsibleSection, SurfaceCard } from '../../../shared/ui';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../../../shared/theme';
import { formatDistanceWithPreferences } from '../../../shared/i18n';
import { usePreferences } from '../../../shared/preferences/PreferencesContext';
import {
  CATEGORY_LABELS,
  createSearchIndex,
  PLACE_CATEGORIES,
  searchPlaces,
  type Place,
  type PlaceCategory,
  type PlaceCoordinates,
} from '../domain/places';
import { findNearbyPlaces, formatEstimatedDistance } from '../domain/nearby';

interface NearbyPlacesProps {
  places: readonly Place[];
  currentLocation: PlaceCoordinates | null;
  onRequestLocation: () => void;
  onViewPlace: (place: Place) => void;
  onRouteToPlace: (place: Place) => void;
}

export function NearbyPlaces({
  places,
  currentLocation,
  onRequestLocation,
  onViewPlace,
  onRouteToPlace,
}: NearbyPlacesProps) {
  const { preferences, t } = usePreferences();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [useCurrentLocation, setUseCurrentLocation] = useState(false);
  const [category, setCategory] = useState<PlaceCategory>('service');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const index = useMemo(() => createSearchIndex(places), [places]);
  const reference = useCurrentLocation
    ? currentLocation
    : (places.find((place) => place.id === referenceId)?.coordinates ?? null);
  const suggestions =
    showSuggestions && query.trim().length >= 2
      ? searchPlaces(index, query).slice(0, 4)
      : [];
  const results = useMemo(() => {
    if (!reference) return [];
    return findNearbyPlaces(
      places.filter((place) => place.category === category),
      reference,
    ).slice(0, 6);
  }, [category, places, reference]);

  return (
    <SurfaceCard style={styles.container} level="raised">
      <CollapsibleSection
        title={t('nearbyHeading')}
        subtitle={t('nearbySubtitle')}
        expanded={expanded}
        onPress={() => setExpanded((value) => !value)}
      >
        <View style={styles.content}>
          <Text style={styles.label}>Ubicación de referencia</Text>
          <TextInput
            accessibilityLabel="Lugar de referencia para buscar cercanos"
            autoCorrect={false}
            spellCheck={false}
            onChangeText={(value) => {
              setQuery(value);
              setReferenceId(null);
              setUseCurrentLocation(false);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            placeholder="Busca un lugar del campus"
            style={styles.input}
            value={useCurrentLocation ? 'Mi ubicación actual' : query}
          />
          {showSuggestions &&
            !useCurrentLocation &&
            query.trim().length >= 2 &&
            suggestions.length === 0 && (
              <Text accessibilityLiveRegion="polite" style={styles.notice}>
                No encontramos ese lugar en el campus.
              </Text>
            )}
          {suggestions.length > 0 && !useCurrentLocation && (
            <View style={styles.suggestions}>
              {suggestions.map((place) => (
                <Pressable
                  accessibilityRole="button"
                  key={place.id}
                  onPress={() => {
                    setReferenceId(place.id);
                    setQuery(place.name);
                    setShowSuggestions(false);
                  }}
                  style={({ pressed }) => [
                    styles.suggestion,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.suggestionText}>{place.name}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setUseCurrentLocation(true);
              setReferenceId(null);
              setQuery('Mi ubicación actual');
              onRequestLocation();
            }}
            style={({ pressed }) => [styles.locationButton, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>Usar mi ubicación</Text>
          </Pressable>
          {useCurrentLocation && !currentLocation && (
            <Text style={styles.notice}>
              Se solicitará permiso si aún no lo has concedido.
            </Text>
          )}
          <Text style={styles.label}>Categoría</Text>
          <ScrollView
            horizontal
            contentContainerStyle={styles.categories}
            showsHorizontalScrollIndicator={false}
          >
            {PLACE_CATEGORIES.map((candidate) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: candidate === category }}
                key={candidate}
                onPress={() => setCategory(candidate)}
                style={[
                  styles.category,
                  candidate === category && styles.categorySelected,
                ]}
              >
                <Text
                  style={[
                    styles.categoryText,
                    candidate === category && styles.categoryTextSelected,
                  ]}
                >
                  {CATEGORY_LABELS[candidate]}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {!reference ? (
            <Text style={styles.notice}>
              Elige un lugar o usa tu ubicación para ver resultados.
            </Text>
          ) : results.length === 0 ? (
            <Text style={styles.notice}>
              No hay lugares de esta categoría en el catálogo.
            </Text>
          ) : (
            <View style={styles.results}>
              {results.map(({ place, distanceMeters }) => (
                <View key={place.id} style={styles.result}>
                  <View style={styles.resultCopy}>
                    <Text style={styles.resultName}>{place.name}</Text>
                    <Text style={styles.distance}>
                      {preferences.distanceUnit === 'metric' &&
                      preferences.language === 'es'
                        ? formatEstimatedDistance(distanceMeters)
                        : `${formatDistanceWithPreferences(distanceMeters, preferences.distanceUnit, preferences.language)} ${preferences.language === 'en' ? 'approx.' : 'aprox.'}`}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel={`Mostrar ${place.name} en el mapa`}
                    accessibilityRole="button"
                    onPress={() => onViewPlace(place)}
                    style={styles.resultAction}
                  >
                    <Text style={styles.actionText}>Mapa</Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Crear una ruta a ${place.name}`}
                    accessibilityRole="button"
                    onPress={() => onRouteToPlace(place)}
                    style={styles.resultAction}
                  >
                    <Text style={styles.actionText}>Ruta</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </CollapsibleSection>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 4, borderWidth: 1, borderColor: colors.divider },
  content: { gap: 12, paddingBottom: 12 },
  label: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: colors.ink,
    backgroundColor: colors.surfaceAlt,
  },
  suggestions: {
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 12,
    overflow: 'hidden',
  },
  suggestion: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  suggestionText: { color: colors.ink, fontSize: 12 },
  locationButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.googleBlueSoft,
  },
  actionText: { color: colors.googleBlueDark, fontSize: 12, fontWeight: '600' },
  categories: { gap: 6, paddingVertical: 2 },
  category: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 999,
  },
  categorySelected: {
    borderColor: colors.googleBlue,
    backgroundColor: colors.googleBlueSoft,
  },
  categoryText: { color: colors.muted, fontSize: 12 },
  categoryTextSelected: { color: colors.googleBlueDark, fontWeight: '700' },
  results: { gap: 4 },
  result: {
    flexWrap: 'wrap',
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderColor: colors.hairline,
  },
  resultCopy: { minWidth: 112, flex: 1, gap: 2 },
  resultName: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  distance: { color: colors.muted, fontSize: 12 },
  resultAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.googleBlueSoft,
  },
  notice: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  pressed: { opacity: 0.72 },
});
