import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  placeCategoryName,
  createSearchIndex,
  MIN_QUERY_LENGTH,
  normalizeSearchText,
  searchPlaces,
  type Place,
} from '../domain/places';
import { colors } from '../../../shared/theme';

interface PlaceSearchProps {
  places: readonly Place[];
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (place: Place) => void;
  onClear: () => void;
}

export function PlaceSearch({
  places,
  query,
  onQueryChange,
  onSelect,
  onClear,
}: PlaceSearchProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchIndex = useMemo(() => createSearchIndex(places), [places]);
  const normalizedQuery = normalizeSearchText(query);
  const matches = useMemo(
    () =>
      Array.from(normalizedQuery).length >= MIN_QUERY_LENGTH
        ? searchPlaces(searchIndex, query).slice(0, 6)
        : [],
    [normalizedQuery, query, searchIndex],
  );
  const hasQuery = query.length > 0;
  const isOpen = showSuggestions && query.trim().length > 0;

  return (
    <View style={styles.container}>
      <View style={styles.searchField}>
        <Text
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={styles.searchIcon}
        >
          ⌕
        </Text>
        <TextInput
          accessibilityLabel="Buscar lugares del campus"
          accessibilityHint="Busca por nombre, categoría o número de parada."
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="never"
          spellCheck={false}
          onChangeText={(value) => {
            setShowSuggestions(true);
            onQueryChange(value);
          }}
          onFocus={() => setShowSuggestions(query.trim().length > 0)}
          placeholder="Edificios, servicios, transporte…"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.input}
          testID="place-search-input"
          value={query}
        />
        {hasQuery && (
          <Pressable
            accessibilityLabel="Borrar búsqueda"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              setShowSuggestions(false);
              onClear();
            }}
            style={styles.clearButton}
            testID="clear-search-button"
          >
            <Text
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={styles.clearText}
            >
              ×
            </Text>
          </Pressable>
        )}
      </View>

      {isOpen && (
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          accessibilityLabel="Sugerencias de lugares"
          style={styles.suggestions}
          testID="search-suggestions"
        >
          {Array.from(normalizedQuery).length < MIN_QUERY_LENGTH ? (
            <Text style={styles.helperText}>Escribe al menos dos caracteres.</Text>
          ) : matches.length === 0 ? (
            <View accessibilityLiveRegion="polite" style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No encontramos ese lugar</Text>
              <Text style={styles.helperText}>
                Prueba con otro nombre, categoría o número de parada.
              </Text>
            </View>
          ) : (
            matches.map((place) => (
              <Pressable
                accessibilityLabel={`${place.name}, ${placeCategoryName(place)}`}
                accessibilityRole="button"
                key={place.id}
                onPress={() => {
                  setShowSuggestions(false);
                  onSelect(place);
                }}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
                testID={`suggestion-${place.id}`}
              >
                <View style={styles.suggestionCopy}>
                  <Text style={styles.suggestionName}>{place.name}</Text>
                  <Text style={styles.suggestionCategory}>
                    {placeCategoryName(place)}
                  </Text>
                </View>
                <Text
                  aria-hidden
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={styles.arrow}
                >
                  ›
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    zIndex: 40,
  },
  searchField: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 28,
    backgroundColor: colors.surface,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  searchIcon: {
    color: colors.googleBlue,
    fontSize: 22,
    lineHeight: 29,
  },
  input: {
    minWidth: 0,
    flex: 1,
    minHeight: 44,
    paddingVertical: 6,
    color: colors.ink,
    fontSize: 15,
  },
  clearButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 16,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    color: colors.muted,
    fontSize: 22,
    lineHeight: 24,
  },
  suggestions: {
    marginTop: 6,
    maxHeight: 288,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 20,
    backgroundColor: colors.surface,
    elevation: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  suggestion: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  pressed: {
    backgroundColor: colors.googleBlueSoft,
  },
  suggestionCopy: {
    flex: 1,
    gap: 2,
  },
  suggestionName: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  suggestionCategory: {
    color: colors.muted,
    fontSize: 12,
  },
  arrow: {
    color: colors.googleBlue,
    fontSize: 22,
    marginLeft: 12,
  },
  emptyState: {
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  emptyTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  helperText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
