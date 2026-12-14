import { categoryForStatus, type ApiErrorCategory } from '@unimovil/contracts';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../ui/ActionButton';
import { colors, radius, spacing, typography } from '../theme';
import { usePreferences } from '../preferences/PreferencesContext';
import type { TranslationKey } from '../i18n';

export class HttpFailure extends Error {
  constructor(readonly status: number) {
    super('HTTP request failed');
  }
}

export type Failure = Exclude<ApiErrorCategory, 'expired'>;
type State = Failure | 'empty' | 'expired' | 'undated';
export function classifyFailure(cause: unknown): Failure {
  if (cause instanceof HttpFailure) {
    const category = categoryForStatus(cause.status);
    return category === 'expired' ? 'unknown' : category;
  }
  if (cause instanceof SyntaxError) return 'server';
  if (
    cause instanceof TypeError ||
    (cause instanceof Error &&
      (/^(AbortError|TimeoutError)$/.test(cause.name) ||
        /network error|failed to fetch|timed? ?out/i.test(cause.message)))
  )
    return 'network';
  return 'unknown';
}

type Translate = (key: TranslationKey) => string;
export function describeState(state: State, t: Translate) {
  return {
    title: t(`state_${state}`),
    action: t(`action_${state}`),
    isError: !['empty', 'expired', 'undated'].includes(state),
    retryable: ['network', 'server', 'rate_limit'].includes(state),
  };
}

export function confirmDiscard(t: Translate, discard: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(t('confirmDiscard'))) discard();
  } else
    Alert.alert(t('confirmDiscard'), undefined, [
      { text: t('cancelAction'), style: 'cancel' },
      { text: t('discardDraft'), style: 'destructive', onPress: discard },
    ]);
}

export function StateBanner({
  state,
  onRetry,
  message,
  offline = false,
}: {
  state: State;
  onRetry?: () => void;
  message?: string;
  offline?: boolean;
}) {
  const { t } = usePreferences();
  const { title, action, isError, retryable } = describeState(state, t);

  const tone = isError
    ? colors.dangerText
    : state === 'empty'
      ? colors.ink
      : colors.warningText;
  const background = isError
    ? styles.error
    : state === 'empty'
      ? styles.empty
      : styles.warning;
  const copy = [styles.copy, { color: tone }];
  return (
    <View testID={`state-${state}`} style={[styles.banner, background]}>
      <View
        accessible
        accessibilityLiveRegion={isError ? 'assertive' : 'polite'}
        accessibilityRole={isError ? 'alert' : undefined}
      >
        <Text style={[styles.title, { color: tone }]}>{title}</Text>
        {message ? <Text style={copy}>{message}</Text> : null}
        <Text style={copy}>{action}</Text>
        {offline ? <Text style={copy}>{t('localMode')}</Text> : null}
      </View>
      {retryable && onRetry ? (
        <ActionButton
          label={t('stateRetry')}
          accessibilityHint={action}
          onPress={onRetry}
          variant="outline"
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  banner: {
    padding: spacing.md,
    gap: spacing.sm,
    flexShrink: 1,
    borderLeftWidth: 4,
    borderRadius: radius.sm,
  },
  error: { backgroundColor: colors.dangerSoft, borderLeftColor: colors.dangerText },
  warning: { backgroundColor: colors.warningSoft, borderLeftColor: colors.warningText },
  empty: { backgroundColor: colors.surfaceAlt, borderLeftColor: colors.ink },
  title: typography.heading,
  copy: typography.secondary,
});
