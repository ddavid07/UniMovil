import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreferences } from '../preferences/PreferencesContext';
import { colors, spacing, typography } from '../theme';

type Props = ScrollViewProps & { onBackToCampus: () => void };

export function ScreenShell({
  onBackToCampus,
  children,
  contentContainerStyle,
  ...props
}: Props) {
  const { t } = usePreferences();
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView
        {...props}
        contentContainerStyle={[styles.content, contentContainerStyle]}
      >
        <Pressable
          accessibilityRole="link"
          onPress={onBackToCampus}
          style={styles.back}
        >
          <Text style={styles.link}>{t('navBackToCampus')}</Text>
        </Pressable>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: {
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
    padding: spacing.lg,
    gap: spacing.lg,
  },
  back: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  link: {
    ...typography.action,
    color: colors.brandStrong,
    textDecorationLine: 'underline',
  },
});
