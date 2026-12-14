import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import type { ReactNode } from 'react';
import { colors, spacing, typography } from '../theme';

type Props = Omit<PressableProps, 'style' | 'children' | 'accessibilityRole'> & {
  title: string;
  expanded: boolean;
  children: ReactNode;
};

export function CollapsibleSection({
  title,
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
        {...props}
        accessibilityRole="button"
        aria-expanded={expanded}
        disabled={disabled}
        accessibilityState={{ ...accessibilityState, expanded, disabled: !!disabled }}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <Text style={[styles.title, disabled && styles.disabled]}>{title}</Text>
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
  title: { ...typography.heading, flex: 1, color: colors.ink },
  disabled: { color: colors.muted },
  indicator: { ...typography.heading, color: colors.primary },
  pressed: { backgroundColor: colors.primarySoft },
});
