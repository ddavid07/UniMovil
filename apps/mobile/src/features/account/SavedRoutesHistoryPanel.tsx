import { SurfaceCard } from '../../shared/ui';
import {
  StateBanner,
  classifyFailure,
  type Failure,
  confirmDiscard,
} from '../../shared/errors';
import { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  buildPublicRouteShareUrl,
  type RecentHistoryEntry,
  type SavedRoute,
} from '@unimovil/contracts';
import { usePreferences } from '../../shared/preferences/PreferencesContext';
import { colors } from '../../shared/theme';

interface SavedRoutesHistoryPanelProps {
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}

export function SavedRoutesHistoryPanel({
  onError,
  onNotice,
}: SavedRoutesHistoryPanelProps) {
  const [failure, setFailure] = useState<Failure | null>(null);
  const [historyFailure, setHistoryFailure] = useState<Failure | null>(null);
  const {
    syncError,
    syncing,
    savedRoutes,
    recentHistory,
    t,
    updateSavedRoute,
    deleteSavedRoute,
    deleteHistoryEntry,
    clearHistory,
  } = usePreferences();

  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');

  function openRouteOnCampus(
    route: Pick<SavedRoute, 'origin' | 'destination' | 'preferredMode'>,
  ): void {
    const shareUrl = buildPublicRouteShareUrl('https://unimovil.local', {
      origin: route.origin,
      destination: route.destination,
      mode: route.preferredMode,
    });
    const queryIndex = shareUrl.indexOf('?');
    const queryString = queryIndex >= 0 ? shareUrl.slice(queryIndex) : '';
    router.push(`/${queryString}` as Href);
  }

  function repeatHistoryEntry(entry: RecentHistoryEntry): void {
    if (entry.entryType === 'search' && entry.queryText) {
      router.push(`/?query=${encodeURIComponent(entry.queryText)}` as Href);
      return;
    }
    if (entry.entryType === 'route' && entry.origin && entry.destination) {
      openRouteOnCampus({
        origin: entry.origin,
        destination: entry.destination,
        preferredMode: entry.preferredMode ?? 'walking',
      });
    }
  }

  async function submitRename(route: SavedRoute): Promise<void> {
    const clean = editingLabel.trim();
    if (!clean) {
      onError(t('routeNameRequired'));
      return;
    }
    onError('');
    setFailure(null);
    try {
      await updateSavedRoute(route.id, {
        label: clean,
        expectedRevision: route.revision,
      });
      setEditingRouteId(null);
      setEditingLabel('');
      onNotice(t('savedRouteUpdated'));
    } catch (cause) {
      setFailure(classifyFailure(cause));
    }
  }

  return (
    <>
      <SurfaceCard style={styles.card} testID="saved-routes-card">
        {failure ? <StateBanner state={failure} /> : null}
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('savedRoutesTitle')}
        </Text>
        {savedRoutes.length === 0 ? (
          syncError || syncing ? null : (
            <StateBanner state="empty" message={t('savedRoutesEmpty')} />
          )
        ) : (
          <View
            role="list"
            accessibilityLabel={t('savedRoutesTitle')}
            style={styles.list}
          >
            {savedRoutes.map((route) => (
              <View key={route.id} role="listitem" style={styles.itemRow}>
                <Text style={styles.itemTitle}>{route.label}</Text>
                <Text style={styles.explanation}>
                  {route.origin.label} → {route.destination.label} (
                  {route.preferredMode === 'transit'
                    ? t('routeModeBus')
                    : t('routeModeWalk')}
                  )
                </Text>
                {editingRouteId === route.id ? (
                  <View style={styles.editBox}>
                    <TextInput
                      accessibilityLabel={t('renameAction')}
                      onChangeText={setEditingLabel}
                      style={styles.input}
                      value={editingLabel}
                    />
                    <View style={styles.actionRow}>
                      <Pressable
                        accessibilityLabel={`${t('saveAction')} · ${route.label}`}
                        accessibilityRole="button"
                        onPress={() => void submitRename(route)}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>
                          {t('saveAction')}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`${t('cancelAction')} · ${route.label}`}
                        accessibilityRole="button"
                        onPress={() => {
                          const discard = () => {
                            setEditingRouteId(null);
                            setEditingLabel('');
                            setFailure(null);
                          };
                          if (editingLabel !== route.label) confirmDiscard(t, discard);
                          else discard();
                        }}
                        style={styles.neutralButton}
                      >
                        <Text style={styles.neutralButtonText}>
                          {t('cancelAction')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.actionRow}>
                    <Pressable
                      accessibilityLabel={`${t('repeatAction')} · ${route.label}`}
                      accessibilityRole="button"
                      onPress={() => openRouteOnCampus(route)}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.secondaryButtonText}>
                        {t('repeatAction')}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`${t('renameAction')} · ${route.label}`}
                      accessibilityRole="button"
                      onPress={() => {
                        const edit = () => {
                          setEditingRouteId(route.id);
                          setEditingLabel(route.label);
                          setFailure(null);
                        };
                        if (
                          editingRouteId &&
                          editingLabel !==
                            savedRoutes.find((item) => item.id === editingRouteId)
                              ?.label
                        )
                          confirmDiscard(t, edit);
                        else edit();
                      }}
                      style={styles.neutralButton}
                    >
                      <Text style={styles.neutralButtonText}>{t('renameAction')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`${t('deleteAction')} · ${route.label}`}
                      accessibilityRole="button"
                      onPress={() =>
                        void deleteSavedRoute(route.id).catch((cause: unknown) =>
                          setFailure(classifyFailure(cause)),
                        )
                      }
                      style={styles.dangerButton}
                    >
                      <Text style={styles.dangerButtonText}>{t('deleteAction')}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </SurfaceCard>

      <SurfaceCard style={styles.card} testID="recent-history-card">
        {historyFailure ? <StateBanner state={historyFailure} /> : null}
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {t('recentHistoryTitle')}
          </Text>
          {recentHistory.length > 0 ? (
            <Pressable
              accessibilityLabel={t('clearHistoryAction')}
              accessibilityRole="button"
              onPress={() => {
                setHistoryFailure(null);
                void clearHistory()
                  .then(() => onNotice(t('historyClearedNotice')))
                  .catch((cause: unknown) => setHistoryFailure(classifyFailure(cause)));
              }}
              style={styles.dangerButton}
            >
              <Text style={styles.dangerButtonText}>{t('clearHistoryAction')}</Text>
            </Pressable>
          ) : null}
        </View>
        {recentHistory.length === 0 ? (
          syncError || syncing ? null : (
            <StateBanner state="empty" message={t('recentHistoryEmpty')} />
          )
        ) : (
          <View
            role="list"
            accessibilityLabel={t('recentHistoryTitle')}
            style={styles.list}
          >
            {recentHistory.map((entry) => {
              const description =
                entry.queryText ??
                [entry.origin?.label, entry.destination?.label].join(' → ');
              return (
                <View key={entry.id} role="listitem" style={styles.itemRow}>
                  <Text style={styles.itemTitle}>
                    {entry.entryType === 'search'
                      ? `${t('historySearchPrefix')}: ${entry.queryText ?? ''}`
                      : `${t('historyRoutePrefix')}: ${entry.origin?.label ?? ''} → ${entry.destination?.label ?? ''}`}
                  </Text>
                  <View style={styles.actionRow}>
                    <Pressable
                      accessibilityLabel={`${t('repeatAction')} · ${description}`}
                      accessibilityRole="button"
                      onPress={() => repeatHistoryEntry(entry)}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.secondaryButtonText}>
                        {t('repeatAction')}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`${t('deleteAction')} · ${description}`}
                      accessibilityRole="button"
                      onPress={() => {
                        setHistoryFailure(null);
                        void deleteHistoryEntry(entry.id).catch((cause: unknown) =>
                          setHistoryFailure(classifyFailure(cause)),
                        );
                      }}
                      style={styles.neutralButton}
                    >
                      <Text style={styles.neutralButtonText}>{t('deleteAction')}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </SurfaceCard>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', flex: 1 },
  copy: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  explanation: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  list: { gap: 10 },
  itemRow: {
    gap: 6,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  itemTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  editBox: { gap: 8 },
  input: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.controlBorder,
    borderRadius: 10,
    backgroundColor: colors.canvas,
    color: colors.ink,
  },
  secondaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  neutralButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.controlBorder,
  },
  neutralButtonText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  dangerButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.dangerSoft,
  },
  dangerButtonText: { color: colors.dangerText, fontSize: 12, fontWeight: '700' },
});
