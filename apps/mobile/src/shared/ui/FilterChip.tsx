import {
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, spacing, radius, typography } from '../theme';

type Props = Omit<PressableProps, 'style' | 'children' | 'accessibilityRole'> & {
  style?: StyleProp<ViewStyle>;
  label: string;
  selected: boolean;
  accessibilityRole?: 'checkbox' | 'radio';
};

export function FilterChip({
  label,
  selected,
  accessibilityRole = 'checkbox',
  accessibilityState,
  disabled = accessibilityState?.disabled ?? false,
  style,
  ...props
}: Props) {
  return (
    <Pressable
      accessibilityLabel={label}
      {...props}
      accessibilityRole={accessibilityRole}
      aria-checked={selected}
      accessibilityState={{
        ...accessibilityState,
        checked: selected,
        disabled: !!disabled,
      }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.selected,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {selected && (
        <Text
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
          aria-hidden
          style={styles.active}
        >
          ✓
        </Text>
      )}
      <Text style={[styles.label, selected && styles.active, disabled && styles.muted]}>
        {label}
      </Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  chip: {
    maxWidth: '100%',
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.primarySoft },
  label: { ...typography.secondary, flexShrink: 1, color: colors.ink },
  active: { ...typography.action, color: colors.primary },
  pressed: { borderColor: colors.primary },
  disabled: { backgroundColor: colors.canvas },
  muted: { color: colors.muted },
});
