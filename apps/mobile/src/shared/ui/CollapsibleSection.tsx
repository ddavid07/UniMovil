import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import type { ReactNode } from 'react';
import { colors, spacing, typography } from '../theme';

type Props = Omit<PressableProps, 'style' | 'children' | 'accessibilityRole'> & {
  title: string;
  subtitle?: string;
  expanded: boolean;
  children: ReactNode;
};

export function CollapsibleSection({
  title,
  subtitle,
  expanded,
  children,
  accessibilityState,
  disabled = accessibilityState?.disabled ?? false,
  ...props
}: Props) {
  return (
    <View>
      <Pressable
        accessibilityLabel={title}
        accessibilityHint={subtitle}
        {...props}
        accessibilityRole="button"
        aria-expanded={expanded}
        disabled={disabled}
        accessibilityState={{ ...accessibilityState, expanded, disabled: !!disabled }}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.copy}>
          <Text style={[styles.title, disabled && styles.disabled]}>{title}</Text>
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        </View>
        <Text
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
          aria-hidden
          style={styles.indicator}
        >
          {expanded ? '−' : '+'}
        </Text>
      </Pressable>
      {expanded && children}
    </View>
  );
}
const styles = StyleSheet.create({
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  copy: { flex: 1, gap: spacing.xs },
  subtitle: { ...typography.caption, color: colors.muted },
  title: { ...typography.heading, color: colors.ink },
  disabled: { color: colors.muted },
  indicator: { ...typography.heading, color: colors.primary },
  pressed: { backgroundColor: colors.primarySoft },
});
