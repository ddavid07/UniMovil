import { categoryForStatus, type ApiErrorCategory } from '@unimovil/contracts';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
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
  return (
    <View
      testID={`state-${state}`}
      style={{
        backgroundColor: '#fff',
        padding: 10,
        flexShrink: 1,
        borderLeftWidth: 4,
        borderLeftColor: isError ? '#B91C1C' : '#1557B0',
        borderRadius: 8,
      }}
    >
      <View
        accessible
        accessibilityLiveRegion={isError ? 'assertive' : 'polite'}
        accessibilityRole={isError ? 'alert' : undefined}
      >
        <Text style={{ fontWeight: '700', color: '#172643' }}>{title}</Text>
        {message ? <Text style={{ color: '#172643' }}>{message}</Text> : null}
        <Text style={{ color: '#172643' }}>{action}</Text>
        {offline ? <Text style={{ color: '#172643' }}>{t('localMode')}</Text> : null}
      </View>
      {retryable && onRetry ? (
        <Pressable
          accessibilityHint={action}
          accessibilityLabel={t('stateRetry')}
          accessibilityRole="button"
          onPress={onRetry}
          style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 10 }}
        >
          <Text style={{ color: '#004697', fontWeight: '700' }}>{t('stateRetry')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
