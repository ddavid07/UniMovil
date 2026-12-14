import {
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typography } from '../theme';

const variants = {
  primary: { backgroundColor: colors.primary, color: colors.surface },
  tonal: { backgroundColor: colors.primarySoft, color: colors.primary },
  outline: { backgroundColor: colors.surface, color: colors.primary },
  ghost: { backgroundColor: 'transparent', color: colors.primary },
  danger: { backgroundColor: colors.dangerText, color: colors.surface },
};

type Props = Omit<PressableProps, 'children' | 'style' | 'accessibilityRole'> & {
  style?: StyleProp<ViewStyle>;
  label: string;
  variant?: keyof typeof variants;
  compact?: boolean;
};

export function ActionButton({
  label,
  variant = 'primary',
  compact = false,
  accessibilityState,
  disabled = accessibilityState?.disabled ?? false,
  style,
  ...props
}: Props) {
  const { color, backgroundColor } = variants[variant];
  return (
    <Pressable
      accessibilityLabel={label}
      {...props}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor },
        variant === 'outline' && styles.outline,
        compact && variant !== 'primary' && styles.compact,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.label, { color: disabled ? colors.muted : color }]}>
        {label}
      </Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  compact: { minHeight: 36, paddingVertical: spacing.xs },
  outline: { borderColor: colors.controlBorder, borderWidth: 1 },
  label: { ...typography.action, textAlign: 'center' },
  pressed: { transform: [{ scale: 0.98 }] },
  disabled: { backgroundColor: colors.divider },
});
