import { View, type ViewProps } from 'react-native';
import { colors, elevation, radius, spacing } from '../theme';

type Props = ViewProps & {
  tone?: 'surface' | 'surfaceAlt';
  level?: keyof typeof elevation;
};

export function SurfaceCard({
  tone = 'surface',
  level = 'flat',
  style,
  ...props
}: Props) {
  return (
    <View
      {...props}
      style={[
        { backgroundColor: colors[tone], borderRadius: radius.lg, padding: spacing.lg },
        elevation[level],
        style,
      ]}
    />
  );
}
