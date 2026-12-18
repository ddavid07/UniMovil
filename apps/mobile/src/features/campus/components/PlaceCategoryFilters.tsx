import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/theme';
import {
  defaultCategories,
  type CatalogCategory,
  type PlaceCategory,
} from '../domain/places';

interface PlaceCategoryFiltersProps {
  categories?: readonly CatalogCategory[];
  activeCategories: ReadonlySet<PlaceCategory>;
  onToggle: (category: PlaceCategory) => void;
  onReset: () => void;
}

export function PlaceCategoryFilters({
  categories = defaultCategories,
  activeCategories,
  onToggle,
  onReset,
}: PlaceCategoryFiltersProps) {
  const allCategoriesActive = categories.every(({ code: category }) =>
    activeCategories.has(category),
  );

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.filters}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {categories.map(({ code: category, name, iconText }) => {
          const isActive = activeCategories.has(category);

          return (
            <Pressable
              accessibilityLabel={`${name}, ${isActive ? 'activa' : 'inactiva'}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isActive }}
              key={category}
              onPress={() => onToggle(category)}
              style={({ pressed }) => [
                styles.filter,
                isActive && styles.filterActive,
                pressed && styles.pressed,
              ]}
              testID={`category-filter-${category}`}
            >
              <View style={[styles.symbol, isActive && styles.symbolActive]}>
                <Text
                  accessibilityElementsHidden
                  style={[styles.symbolText, isActive && styles.symbolTextActive]}
                >
                  {iconText}
                </Text>
              </View>
              <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                {name}
              </Text>
              {isActive && (
                <Text
                  aria-hidden
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={styles.filterTextActive}
                >
                  ✓
                </Text>
              )}
            </Pressable>
          );
        })}

        <Pressable
          accessibilityLabel="Restablecer todas las categorías"
          accessibilityRole="button"
          accessibilityState={{ disabled: allCategoriesActive }}
          disabled={allCategoriesActive}
          onPress={onReset}
          style={({ pressed }) => [
            styles.resetButton,
            allCategoriesActive && styles.resetDisabled,
            pressed && styles.pressed,
          ]}
          testID="reset-category-filters"
        >
          <Text
            style={[styles.resetText, allCategoriesActive && styles.resetTextDisabled]}
          >
            Restablecer
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resetButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 999,
    backgroundColor: colors.surface,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  resetDisabled: {
    borderColor: colors.divider,
  },
  resetText: {
    color: colors.googleBlue,
    fontSize: 12,
    fontWeight: '700',
  },
  resetTextDisabled: {
    color: colors.muted,
  },
  filters: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 5,
    paddingVertical: 5,
  },
  filter: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 7,
    paddingRight: 12,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 999,
    backgroundColor: colors.surface,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 1 },
  },
  filterActive: {
    borderColor: colors.primary,
    backgroundColor: colors.googleBlueSoft,
  },
  symbol: {
    minWidth: 24,
    minHeight: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: colors.hairline,
  },
  symbolActive: {
    backgroundColor: colors.googleBlue,
  },
  symbolText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  symbolTextActive: {
    color: colors.surface,
  },
  filterText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '500',
  },
  filterTextActive: {
    color: colors.googleBlueDark,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.82,
  },
});
