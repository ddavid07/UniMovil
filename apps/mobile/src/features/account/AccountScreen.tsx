import { SurfaceCard, ScreenShell } from '../../shared/ui';
import {
  StateBanner,
  classifyFailure,
  type Failure,
  confirmDiscard,
} from '../../shared/errors';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from './AuthProvider';
import { catalogRepository } from '../campus/data/repository';
import { placeCategoryName, type Place } from '../campus/domain/places';
import { CAMPUS_TRANSIT } from '../campus/domain/transit';
import { favoriteTypes } from '@unimovil/contracts';
import { colors } from '../../shared/theme';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { PreferencesPanel } from './PreferencesPanel';
import { SavedRoutesHistoryPanel } from './SavedRoutesHistoryPanel';
import { NotificationInboxPanel } from './NotificationInboxPanel';
import { getArtifactReleaseMetadata } from '../../shared/version-info';

type FavoriteType = (typeof favoriteTypes)[number];
type FavoriteResource = {
  resourceType: FavoriteType;
  resourceId: string;
  name: string;
  category: string;
};

interface Favorite {
  id: string;
  resourceType: FavoriteType;
  resourceId: string;
}

interface Profile {
  relationship: string | null;
}

const RELATIONSHIPS = [
  { id: null, labelKey: 'relationshipNone' },
  { id: 'student', labelKey: 'relationshipStudent' },
  { id: 'faculty', labelKey: 'relationshipFaculty' },
  { id: 'staff', labelKey: 'relationshipStaff' },
  { id: 'visitor', labelKey: 'relationshipVisitor' },
  { id: 'other', labelKey: 'relationshipOther' },
] as const;

type FormMode = 'sign-in' | 'sign-up' | 'recovery';

export function AccountScreen() {
  const { user, loading, signUp, signIn, signOut, requestRecovery, request, refresh } =
    useAuth();
  const { t } = usePreferences();
  const artifactMetadata = useMemo(() => getArtifactReleaseMetadata(), []);
  const [mode, setMode] = useState<FormMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [authFailure, setAuthFailure] = useState<Failure | null>(null);
  const [profileFailure, setProfileFailure] = useState<Failure | null>(null);
  const [deleteFailure, setDeleteFailure] = useState<Failure | null>(null);
  const [loadFailure, setLoadFailure] = useState<Failure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pendingProfile, setPendingProfile] = useState<Profile | null>(null);
  function leave(action: () => void) {
    if (email || password || pendingProfile) confirmDiscard(t, action);
    else action();
  }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState<readonly Place[] | null>(null);
  const [favorites, setFavorites] = useState<readonly Favorite[]>([]);
  const [profile, setProfile] = useState<Profile>({ relationship: null });
  const [search, setSearch] = useState('');
  const [resourceType, setResourceType] = useState<FavoriteType | 'all'>('all');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    void catalogRepository.list().then(setPlaces);
  }, []);

  useEffect(() => {
    if (!user) {
      setFavorites([]);
      setProfile({ relationship: null });
      setPendingProfile(null);
      return;
    }
    let current = true;
    setLoadFailure(null);
    void Promise.all([request('/me'), request('/me/favorites')])
      .then(async ([profileResponse, favoriteResponse]) => {
        const profileResult = (await profileResponse.json()) as Profile;
        const favoriteResult = (await favoriteResponse.json()) as {
          favorites: Favorite[];
        };
        if (!current) return;
        setProfile(profileResult);
        setFavorites(favoriteResult.favorites);
      })
      .catch((cause: unknown) => {
        if (current) setLoadFailure(classifyFailure(cause));
      });
    return () => {
      current = false;
    };
  }, [attempt, request, user]);

  const resources = useMemo<readonly FavoriteResource[]>(
    () => [
      ...(places ?? []).map((place) => ({
        resourceType: 'place' as const,
        resourceId: place.id,
        name: place.name,
        category: placeCategoryName(place),
      })),
      ...CAMPUS_TRANSIT.stops.map((stop) => ({
        resourceType: 'transit-stop' as const,
        resourceId: stop.id,
        name: stop.name,
        category: `${t('favoritesStopsFilter')} EMT ${stop.reference}`,
      })),
      ...CAMPUS_TRANSIT.lines.map((line) => ({
        resourceType: 'transit-line' as const,
        resourceId: line.id,
        name: `${line.reference} · ${line.name}`,
        category: `${t('favoritesLinesFilter')} EMT`,
      })),
    ],
    [places, t],
  );
  const favoriteKeys = useMemo(
    () =>
      new Set(
        favorites.map((favorite) => `${favorite.resourceType}:${favorite.resourceId}`),
      ),
    [favorites],
  );
  const filteredResources = useMemo(() => {
    const query = search
      .trim()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLocaleLowerCase('es');
    return resources
      .filter(
        (resource) => resourceType === 'all' || resource.resourceType === resourceType,
      )
      .filter(
        (resource) =>
          !query ||
          resource.name
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .toLocaleLowerCase('es')
            .includes(query),
      )
      .slice(0, 30);
  }, [resourceType, resources, search]);

  function switchMode(nextMode: FormMode): void {
    setMode(nextMode);
    setAuthFailure(null);
    setAuthNotice('');
  }

  async function submitCredentials(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError('');
    setFailure(null);
    setAuthFailure(null);
    setNotice('');
    setAuthNotice('');
    try {
      if (mode === 'sign-up') {
        setAuthNotice(await signUp(email.trim(), password));
      } else if (mode === 'recovery') {
        await requestRecovery(email.trim());
        setAuthNotice(t('authRecoverySent'));
      } else {
        await signIn(email.trim(), password);
      }
      setEmail('');
      setPassword('');
    } catch (cause) {
      setAuthFailure(classifyFailure(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleFavorite(resource: FavoriteResource): Promise<void> {
    setError('');
    setFailure(null);
    try {
      const favorite = favorites.find(
        (item) =>
          item.resourceType === resource.resourceType &&
          item.resourceId === resource.resourceId,
      );
      if (favorite) {
        await request(`/me/favorites/${favorite.id}`, { method: 'DELETE' });
        setFavorites((current) => current.filter((item) => item.id !== favorite.id));
      } else {
        const response = await request('/me/favorites', {
          method: 'POST',
          body: JSON.stringify({
            resourceType: resource.resourceType,
            resourceId: resource.resourceId,
          }),
        });
        const created = (await response.json()) as Favorite;
        setFavorites((current) => [created, ...current]);
      }
    } catch (cause) {
      setFailure(classifyFailure(cause));
    }
  }

  async function saveProfile(relationship: string | null): Promise<void> {
    setError('');
    setFailure(null);
    setProfileFailure(null);
    setProfileNotice('');
    try {
      const response = await request('/me', {
        method: 'PATCH',
        body: JSON.stringify({ relationship }),
      });
      setProfile((await response.json()) as Profile);
      setPendingProfile(null);
      setProfileNotice(t('profileUpdated'));
    } catch (cause) {
      setPendingProfile({ relationship });
      setProfileFailure(classifyFailure(cause));
    }
  }

  async function deleteAccount(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError('');
    setFailure(null);
    setDeleteFailure(null);
    try {
      await request('/me', { method: 'DELETE' });
      await signOut().catch(() => undefined);
      await refresh();
      setConfirmDelete(false);
      setAuthNotice(t('accountDeletedNotice'));
    } catch (cause) {
      setDeleteFailure(classifyFailure(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScreenShell onBackToCampus={() => leave(() => router.replace('/'))}>
      <View style={styles.topBar}>
        <View style={styles.linkRow}>
          <Pressable
            accessibilityRole="link"
            onPress={() => leave(() => router.push('/incidents'))}
          >
            <Text style={styles.backLink}>{t('navIncidents')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => leave(() => router.push('/help' as Href))}
          >
            <Text style={styles.backLink}>{t('navHelp')}</Text>
          </Pressable>
        </View>
      </View>
      {loadFailure ? (
        <StateBanner state={loadFailure} onRetry={() => setAttempt((n) => n + 1)} />
      ) : null}
      {failure ? <StateBanner state={failure} /> : null}
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('accountEyebrow')}</Text>
        <Text accessibilityRole="header" style={styles.pageTitle}>
          {t('accountTitle')}
        </Text>
        <Text style={styles.copy}>{t('accountIntro')}</Text>
      </View>

      <PreferencesPanel
        signedIn={Boolean(user)}
        onNotice={setNotice}
        onError={setError}
      />
      {user ? <NotificationInboxPanel onNotice={setNotice} onError={setError} /> : null}

      <SurfaceCard style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('privacySectionTitle')}
        </Text>
        <Text style={styles.copy}>{t('privacyLocationDetail')}</Text>
        <Text style={styles.copy}>{t('privacyAccountDetail')}</Text>
        {Platform.OS !== 'web' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void Linking.openSettings().catch(() => setError(t('openSettingsFailed')))
            }
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              Abrir ajustes del dispositivo
            </Text>
          </Pressable>
        ) : null}
      </SurfaceCard>

      {loading ? (
        <SurfaceCard style={styles.card}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.copy}>{t('authChecking')}</Text>
        </SurfaceCard>
      ) : !user ? (
        <SurfaceCard style={styles.card} testID="auth-form-card">
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {mode === 'sign-in'
              ? t('authSignInTitle')
              : mode === 'sign-up'
                ? t('authCreateTitle')
                : t('authRecoveryTitle')}
          </Text>
          <Text style={styles.copy}>{t('authAccountExplanation')}</Text>
          <TextInput
            accessibilityLabel={t('authEmailLabel')}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            onSubmitEditing={() => {
              if (mode === 'recovery') void submitCredentials();
            }}
            placeholder={t('authEmailLabel')}
            style={styles.input}
            value={email}
          />
          {mode !== 'recovery' && (
            <TextInput
              accessibilityLabel={t('authPasswordLabel')}
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              onChangeText={setPassword}
              onSubmitEditing={() => void submitCredentials()}
              placeholder={t('authPasswordPlaceholder')}
              secureTextEntry
              style={styles.input}
              value={password}
            />
          )}
          {authFailure ? (
            <View testID="auth-form-feedback">
              <StateBanner
                state={authFailure}
                onRetry={() => void submitCredentials()}
              />
            </View>
          ) : null}
          {authNotice ? (
            <Text
              accessibilityLiveRegion="polite"
              style={styles.notice}
              testID="auth-form-notice"
            >
              {authNotice}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void submitCredentials()}
            style={styles.primaryButton}
          >
            {busy ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {mode === 'sign-in'
                  ? t('authSignInAction')
                  : mode === 'sign-up'
                    ? t('authCreateAction')
                    : t('authRecoveryAction')}
              </Text>
            )}
          </Pressable>
          <View style={styles.linkRow}>
            {mode !== 'sign-in' && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => switchMode('sign-in')}
              >
                <Text style={styles.inlineLink}>{t('authSignInAction')}</Text>
              </Pressable>
            )}
            {mode !== 'sign-up' && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => switchMode('sign-up')}
              >
                <Text style={styles.inlineLink}>{t('authCreateAction')}</Text>
              </Pressable>
            )}
            {mode !== 'recovery' && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => switchMode('recovery')}
              >
                <Text style={styles.inlineLink}>{t('authForgotPassword')}</Text>
              </Pressable>
            )}
          </View>
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard style={styles.card} testID="profile-session-card">
            <View style={styles.sectionHeading}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Sesión iniciada
                </Text>
                <Text style={styles.copy}>{user.email ?? t('accountConfirmed')}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  void signOut().catch((cause: unknown) =>
                    setProfileFailure(classifyFailure(cause)),
                  )
                }
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>{t('authSignOut')}</Text>
              </Pressable>
            </View>
            <Text style={styles.label}>{t('accountRelationLabel')}</Text>
            <View
              accessibilityLabel={t('accountRelationLabel')}
              accessibilityRole="radiogroup"
              style={styles.relationships}
            >
              {RELATIONSHIPS.map((item) => (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected: (pendingProfile ?? profile).relationship === item.id,
                  }}
                  key={item.labelKey}
                  onPress={() => void saveProfile(item.id)}
                  style={[
                    styles.relationship,
                    (pendingProfile ?? profile).relationship === item.id &&
                      styles.relationshipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.relationshipText,
                      (pendingProfile ?? profile).relationship === item.id &&
                        styles.relationshipTextSelected,
                    ]}
                  >
                    {t(item.labelKey)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.explanation}>{t('accountRelationExplanation')}</Text>
            {profileFailure ? (
              <View testID="profile-feedback-error">
                <StateBanner state={profileFailure} />
              </View>
            ) : null}
            {profileNotice ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.notice}
                testID="profile-feedback-notice"
              >
                {profileNotice}
              </Text>
            ) : null}
          </SurfaceCard>

          <SurfaceCard style={styles.card}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t('favoritesHeading')}
            </Text>
            <Text style={styles.copy}>{t('favoritesDescription')}</Text>
            <View
              accessibilityLabel={t('favoritesHeading')}
              accessibilityRole="radiogroup"
              style={styles.linkRow}
            >
              {(
                [
                  { id: 'all', label: t('favoritesAllFilter') },
                  { id: 'place', label: t('favoritesPlacesFilter') },
                  { id: 'transit-stop', label: t('favoritesStopsFilter') },
                  { id: 'transit-line', label: t('favoritesLinesFilter') },
                ] as const
              ).map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: resourceType === item.id }}
                  onPress={() => setResourceType(item.id)}
                  style={[
                    styles.typeFilter,
                    resourceType === item.id && styles.typeFilterSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeFilterText,
                      resourceType === item.id && styles.typeFilterTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              accessibilityLabel={t('favoritesSearchLabel')}
              onChangeText={setSearch}
              placeholder={t('favoritesSearchPlaceholder')}
              style={styles.input}
              value={search}
            />
            <View style={styles.favoriteList}>
              {filteredResources.map((resource) => {
                const selected = favoriteKeys.has(
                  `${resource.resourceType}:${resource.resourceId}`,
                );
                return (
                  <View
                    key={`${resource.resourceType}:${resource.resourceId}`}
                    style={styles.favoriteRow}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.favoriteName}>{resource.name}</Text>
                      <Text style={styles.explanation}>{resource.category}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => void toggleFavorite(resource)}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.secondaryButtonText}>
                        {selected ? t('favoriteRemove') : t('favoriteSave')}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
              {filteredResources.length === 0 && (
                <Text style={styles.copy}>{t('favoritesNoMatches')}</Text>
              )}
            </View>
            <Text style={styles.label}>
              {t('favoritesSavedCount')} ({favorites.length})
            </Text>
            {favorites.length === 0 ? (
              <Text style={styles.copy}>{t('favoritesEmpty')}</Text>
            ) : (
              favorites.map((favorite) => {
                const resource = resources.find(
                  (item) =>
                    item.resourceType === favorite.resourceType &&
                    item.resourceId === favorite.resourceId,
                );
                return (
                  <Text key={favorite.id} style={styles.favoriteName}>
                    {resource?.name ??
                      (favorite.resourceType === 'place'
                        ? places === null
                          ? 'Consultando lugar…'
                          : `${t('favoritePlaceUnavailable')} (${favorite.resourceId})`
                        : `${t('favoriteResourceRetired')} (${favorite.resourceId})`)}
                  </Text>
                );
              })
            )}
          </SurfaceCard>

          <SavedRoutesHistoryPanel onError={setError} onNotice={setNotice} />

          <SurfaceCard style={styles.card} testID="delete-account-card">
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {t('deleteAccountHeading')}
            </Text>
            <Text style={styles.copy}>{t('deleteAccountDescription')}</Text>
            {deleteFailure ? (
              <View testID="delete-account-feedback">
                <StateBanner
                  state={deleteFailure}
                  onRetry={() => void deleteAccount()}
                />
              </View>
            ) : null}
            {!confirmDelete ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setConfirmDelete(true)}
                style={styles.dangerButton}
              >
                <Text style={styles.dangerButtonText}>{t('deleteAccountAction')}</Text>
              </Pressable>
            ) : (
              <View style={styles.confirmBox}>
                <Text accessibilityRole="alert" style={styles.copy}>
                  {t('deleteAccountWarning')}
                </Text>
                <View style={styles.linkRow}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void deleteAccount()}
                    style={styles.dangerButton}
                  >
                    <Text style={styles.dangerButtonText}>
                      {busy ? t('deletingAccount') : t('confirmAccountDeletion')}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setConfirmDelete(false);
                      setDeleteFailure(null);
                    }}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>{t('cancelAction')}</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </SurfaceCard>
        </>
      )}

      <SurfaceCard style={styles.card}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('accountHelpSectionTitle')}
        </Text>
        <Text style={styles.copy}>
          {artifactMetadata.appName} v{artifactMetadata.version}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => leave(() => router.push('/help' as Href))}
          style={styles.secondaryButton}
          testID="account-open-help"
        >
          <Text style={styles.secondaryButtonText}>{t('accountHelpLink')}</Text>
        </Pressable>
      </SurfaceCard>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
  },
  backLink: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  header: { gap: 6, paddingBottom: 6 },
  eyebrow: {
    color: colors.brandStrong,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  pageTitle: { color: colors.ink, fontSize: 25, fontWeight: '700' },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  card: {
    gap: 11,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  primaryButton: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  primaryButtonText: { color: colors.surface, fontWeight: '700' },
  secondaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  dangerButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.dangerSoft,
  },
  dangerButtonText: { color: colors.dangerText, fontSize: 12, fontWeight: '700' },
  linkRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  inlineLink: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  label: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  relationships: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  relationship: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 18,
  },
  relationshipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  relationshipText: { color: colors.muted, fontSize: 12 },
  relationshipTextSelected: { color: colors.primary, fontWeight: '700' },
  explanation: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  favoriteList: { gap: 7 },
  typeFilter: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 17,
  },
  typeFilterSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  typeFilterText: { color: colors.muted, fontSize: 12 },
  typeFilterTextSelected: { color: colors.primary, fontWeight: '700' },
  favoriteRow: {
    minHeight: 50,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  favoriteName: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  confirmBox: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.dangerText,
  },
  error: {
    padding: 12,
    borderRadius: 10,
    color: colors.dangerText,
    backgroundColor: colors.dangerSoft,
    fontSize: 13,
  },
  notice: {
    padding: 12,
    borderRadius: 10,
    color: colors.success,
    backgroundColor: colors.successSoft,
    fontSize: 13,
  },
});
