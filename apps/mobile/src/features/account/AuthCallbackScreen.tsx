import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { colors, radius, spacing, typography } from '../../shared/theme';
import { ActionButton, ScreenShell, SurfaceCard } from '../../shared/ui';
import { getMobileSupabaseClient } from './supabase-client';

export function AuthCallbackScreen() {
  const { code, type } = useLocalSearchParams<{ code?: string; type?: string }>();
  const { t } = usePreferences();
  const handled = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    let active = true;
    void (async () => {
      try {
        if (Platform.OS !== 'web' && typeof code === 'string') {
          const { error: exchangeError } =
            await getMobileSupabaseClient().auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        }
        if (!active) return;
        router.replace(type === 'recovery' ? '/reset-password' : '/account');
      } catch {
        if (active) {
          setError('El enlace ya no es válido. Solicita uno nuevo desde tu cuenta.');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [code, type]);

  return (
    <ScreenShell onBackToCampus={() => router.replace('/')}>
      <SurfaceCard style={styles.card}>
        <Text style={styles.eyebrow}>{t('accountEyebrow')}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {error ? 'Enlace no disponible' : t('authChecking')}
        </Text>
        {error ? (
          <>
            <View
              accessible
              accessibilityLiveRegion="assertive"
              accessibilityRole="alert"
              style={styles.errorBanner}
            >
              <Text style={styles.errorText}>{error}</Text>
            </View>
            <ActionButton
              label="Ir a la cuenta"
              onPress={() => router.replace('/account')}
              testID="auth-callback-go-account"
              variant="primary"
            />
          </>
        ) : (
          <View style={styles.loadingRow}>
            <ActivityIndicator
              accessibilityLabel={t('authChecking')}
              color={colors.primary}
            />
            <Text accessibilityLiveRegion="polite" style={styles.copy}>
              {t('authChecking')}
            </Text>
          </View>
        )}
      </SurfaceCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  eyebrow: {
    ...typography.caption,
    color: colors.brandStrong,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  title: {
    ...typography.title,
    color: colors.ink,
  },
  copy: {
    ...typography.secondary,
    color: colors.muted,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorBanner: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.dangerText,
  },
  errorText: {
    ...typography.secondary,
    color: colors.dangerText,
    fontWeight: '600',
  },
});
