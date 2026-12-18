import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  StateBanner,
  classifyFailure,
  confirmDiscard,
  type Failure,
} from '../../shared/errors';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { colors, radius, spacing, typography } from '../../shared/theme';
import { ActionButton, ScreenShell, SurfaceCard } from '../../shared/ui';
import { useAuth } from './AuthProvider';

export function ResetPasswordScreen() {
  const { updatePassword } = useAuth();
  const { t } = usePreferences();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [submitFailure, setSubmitFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const dirty = Boolean(password || confirmation);

  function leave(action: () => void): void {
    if (busy) return;
    if (dirty) {
      confirmDiscard(t, () => {
        setPassword('');
        setConfirmation('');
        setError('');
        setSubmitFailure(null);
        action();
      });
    } else {
      action();
    }
  }

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const token = fragment.get('access_token');
    const recoveryType = fragment.get('type');
    window.history.replaceState(
      null,
      document.title,
      `${window.location.pathname}${window.location.search}`,
    );
    if (recoveryType === 'recovery' && token) {
      setAccessToken(token);
    } else {
      setError('El enlace de recuperación no es válido o ha caducado. Solicita otro.');
    }
  }, []);

  async function submit(): Promise<void> {
    setError('');
    setNotice('');
    setSubmitFailure(null);
    if (password.length < 12) {
      setError('La contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (password !== confirmation) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await updatePassword(accessToken, password);
      setNotice('La contraseña se ha actualizado. Ya puedes iniciar sesión.');
      setPassword('');
      setConfirmation('');
      setTimeout(() => router.replace('/account'), 900);
    } catch (cause) {
      setSubmitFailure(classifyFailure(cause));
    } finally {
      setBusy(false);
    }
  }

  const submitDisabled = busy || (Platform.OS === 'web' && !accessToken);

  return (
    <ScreenShell onBackToCampus={() => leave(() => router.replace('/'))}>
      <SurfaceCard style={styles.card}>
        <Text style={styles.eyebrow}>{t('accountEyebrow')}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Restablecer contraseña
        </Text>
        <Text style={styles.copy}>
          Elige una contraseña nueva de al menos 12 caracteres.
        </Text>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Nueva contraseña</Text>
          <TextInput
            accessibilityLabel="Nueva contraseña"
            autoComplete="new-password"
            editable={!busy}
            onChangeText={setPassword}
            placeholder={t('authPasswordPlaceholder')}
            placeholderTextColor={colors.muted}
            secureTextEntry
            style={styles.input}
            value={password}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Confirmar nueva contraseña</Text>
          <TextInput
            accessibilityLabel="Confirmar nueva contraseña"
            autoComplete="new-password"
            editable={!busy}
            onChangeText={setConfirmation}
            placeholder={t('authPasswordPlaceholder')}
            placeholderTextColor={colors.muted}
            secureTextEntry
            style={styles.input}
            value={confirmation}
          />
        </View>

        {error ? (
          <View
            accessible
            accessibilityLiveRegion="assertive"
            accessibilityRole="alert"
            style={styles.errorBanner}
          >
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {submitFailure ? (
          <StateBanner state={submitFailure} onRetry={() => void submit()} />
        ) : null}

        {notice ? (
          <View accessible accessibilityLiveRegion="polite" style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <ActionButton
          disabled={submitDisabled}
          label={busy ? 'Guardando…' : 'Actualizar contraseña'}
          onPress={() => void submit()}
          testID="reset-password-submit"
          variant="primary"
        />

        <Pressable
          accessibilityRole="link"
          onPress={() => leave(() => router.replace('/account'))}
          style={styles.accountLinkTouch}
          testID="reset-password-back-account"
        >
          <Text style={styles.accountLink}>Volver a la cuenta</Text>
        </Pressable>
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
  fieldGroup: {
    gap: spacing.xs,
  },
  label: {
    ...typography.caption,
    color: colors.ink,
    fontWeight: '700',
  },
  input: {
    ...typography.body,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    color: colors.ink,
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
  noticeBanner: {
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.successSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.successText,
  },
  noticeText: {
    ...typography.secondary,
    color: colors.successText,
    fontWeight: '600',
  },
  accountLinkTouch: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accountLink: {
    ...typography.action,
    color: colors.brandStrong,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
});
